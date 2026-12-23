import asyncio
from datetime import UTC, timedelta

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

import agent
from db import (
    Discovery,
    Event,
    Opportunity,
    Preferences,
    Run,
    Session,
    Window,
    now,
    owner,
)
from domain import Availability, Criteria, evaluate
from provider import ProviderError


def log(db, run, message):
    db.add(Event(user_id=run.user_id, run_id=run.id, message=message))


def as_utc(value):
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def load_window(db, user):
    row = db.scalar(select(Window).where(Window.user_id == user))
    return Availability(start=as_utc(row.start), end=as_utc(row.end)) if row else None


def claim():
    with Session.begin() as db:
        stale = select(Run).where(
            Run.user_id == owner(),
            Run.status == "running",
            Run.started < now() - timedelta(minutes=3),
        )
        for run in db.scalars(stale.with_for_update(skip_locked=True)):
            run.status = "failed"
            run.finished = now()
            run.error = "Worker interrupted. Run again."
            log(db, run, run.error)
        run = db.scalar(
            select(Run)
            .where(Run.user_id == owner(), Run.status == "queued")
            .order_by(Run.created)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if not run:
            return None
        run.status = "running"
        run.started = now()
        log(db, run, "Started discovery for " + run.criteria["location"])
        return run.id


def persist(db, run, items, criteria, window):
    insert = (
        postgres_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
    )
    unique = {
        item.fingerprint: item for item in items if evaluate(item, criteria, window)
    }
    for key, item in sorted(unique.items()):
        data = item.model_dump(mode="json")
        stmt = insert(Opportunity).values(
            user_id=run.user_id, fingerprint=key, data=data, verified=now()
        )
        stmt = stmt.on_conflict_do_update(
            index_elements=["user_id", "fingerprint"],
            set_={"data": data, "verified": now()},
        )
        event_id = db.scalar(stmt.returning(Opportunity.id))
        db.add(Discovery(run_id=run.id, opportunity_id=event_id))
    run.status = "completed"
    run.finished = now()
    unknown = sum(item.price is None for item in items)
    log(
        db,
        run,
        f"Checked {len(items)} candidates against location, dates and budget. {unknown} had no listed price.",
    )
    log(
        db,
        run,
        f"Found {len(unique)} distinct {'match' if len(unique) == 1 else 'matches'} for {criteria.category}.",
    )


async def execute(run_id):
    try:
        with Session.begin() as db:
            run = db.get(Run, run_id)
            if run.status != "running":
                return
            prefs = db.get(Preferences, run.user_id).data
            criteria = Criteria.model_validate(run.criteria)
            apply_window = (
                criteria.confirmed_only
                or criteria.use_availability is True
                or (criteria.use_availability is None and run.watch_id is not None)
            )
            window = load_window(db, run.user_id) if apply_window else None
            log(
                db,
                run,
                "Checked confirmed availability."
                if window
                else "Searched without an availability filter.",
            )
        async with asyncio.timeout(90):
            rows = await agent.discover(criteria, prefs, window)
        with Session.begin() as db:
            run = db.get(Run, run_id, with_for_update=True)
            if run.status != "running":
                return
            window = load_window(db, run.user_id) if apply_window else None
            persist(db, run, rows, criteria, window)
    except Exception as exc:
        with Session.begin() as db:
            run = db.get(Run, run_id, with_for_update=True)
            if run.status != "running":
                return
            run.status = "failed"
            run.finished = now()
            run.error = (
                str(exc)
                if isinstance(exc, ProviderError)
                else "Discovery timed out."
                if isinstance(exc, TimeoutError)
                else "Discovery failed. Check provider configuration, model access and credentials."
            )
            log(db, run, run.error)


async def main():
    while True:
        job = claim()
        if job:
            await execute(job)
        else:
            await asyncio.sleep(1)


if __name__ == "__main__":
    asyncio.run(main())
