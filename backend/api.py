from contextlib import asynccontextmanager
from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DB

import agent
from db import (
    Discovery,
    Event,
    Opportunity,
    Preferences,
    Run,
    Saved,
    Session,
    User,
    Watch,
    Window,
    now,
    owner,
    seed,
    settings,
)
from domain import Availability, Criteria, today
from worker import as_utc, load_window, log


@asynccontextmanager
async def lifespan(app):
    seed()
    yield


app = FastAPI(lifespan=lifespan)


@app.middleware("http")
async def local_api(request: Request, call_next):
    if request.method != "GET" and request.headers.get("x-offday") != "1":
        return JSONResponse({"detail": "Missing app header"}, 403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


def connection():
    with Session.begin() as db:
        yield db


Database = Annotated[DB, Depends(connection, scope="function")]


def owned(db, model, id):
    row = db.scalar(
        select(model).where(model.id == id, model.user_id == owner()).with_for_update()
    )
    if not row:
        raise HTTPException(404, "Item unavailable.")
    return row


class SearchFilters(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    location: str | None = Field(default=None, min_length=2, max_length=100)
    dates: Literal["upcoming", "weekend", "custom"] | None = None
    start: date | None = None
    end: date | None = None
    budget: float | None = Field(default=None, gt=0, le=100000)
    availability: bool = False


class Prompt(BaseModel):
    text: str = Field(min_length=3, max_length=400)
    filters: SearchFilters | None = None


class Toggle(BaseModel):
    active: bool


@app.post("/interpret")
async def interpret(prompt: Prompt, db: Database):
    try:
        data = await agent.extract(prompt.text)
    except Exception:
        raise HTTPException(
            502, "Could not interpret the request. Check Bedrock access or try again."
        ) from None
    if prompt.filters is not None:
        filters = prompt.filters
        prefs = db.get(Preferences, owner()).data
        day = today()
        date_phrase = data.get("date_phrase")
        has_requested_dates = (
            isinstance(date_phrase, str)
            and bool(date_phrase.strip())
            and date_phrase.strip().casefold() in prompt.text.casefold()
        )
        data = {
            key: value for key, value in data.items() if key in Criteria.model_fields
        }
        data["location"] = filters.location or data.get("location") or prefs["city"]
        data["category"] = data.get("category") or prompt.text.strip()[:80]
        data["frequency"] = (
            "Daily" if str(data.get("frequency")).lower() == "daily" else "Weekly"
        )
        data["confirmed_only"] = filters.availability
        data["use_availability"] = filters.availability
        if "budget" in filters.model_fields_set:
            data["budget"] = filters.budget
        if filters.dates == "custom":
            data.update(start=filters.start, end=filters.end)
        elif filters.dates == "weekend":
            saturday = day + timedelta(days=5 - day.weekday())
            data.update(start=saturday, end=saturday + timedelta(days=1))
        elif (
            filters.dates == "upcoming"
            or not has_requested_dates
            or not (data.get("start") or data.get("end"))
        ):
            data.update(start=day, end=day + timedelta(days=29))
        elif data.get("start") and not data.get("end"):
            data["end"] = data["start"]
    else:
        data.pop("date_phrase", None)
    try:
        criteria = Criteria.model_validate(data)
        missing = (
            ["date range"]
            if prompt.filters is not None and criteria.end < today()
            else []
        )
        return {"draft": criteria, "missing": missing}
    except ValidationError as exc:
        missing = [e["loc"][0] if e["loc"] else "date range" for e in exc.errors()]
        return {
            "draft": {
                k: v
                for k, v in data.items()
                if k in Criteria.model_fields and k not in missing
            },
            "missing": missing,
        }


def check(c):
    if c.end < today():
        raise HTTPException(422, "Please choose dates that have not passed.")


@app.post("/watches")
def create(c: Criteria, db: Database):
    check(c)
    watch = Watch(user_id=owner(), criteria=c.model_dump(mode="json"))
    db.add(watch)
    db.flush()
    db.add(Event(user_id=owner(), message="Created watch · " + c.objective))
    return {"id": watch.id}


def editable(db, id):
    w = owned(db, Watch, id)
    if db.scalar(
        select(Run.id).where(Run.watch_id == id, Run.status.in_(["queued", "running"]))
    ):
        raise HTTPException(409, "Wait for the current run to finish.")
    return w


@app.put("/watches/{id}")
def edit(id: str, c: Criteria, db: Database):
    check(c)
    editable(db, id).criteria = c.model_dump(mode="json")
    db.add(Event(user_id=owner(), message="Updated watch · " + c.objective))
    return {"id": id}


@app.patch("/watches/{id}")
def toggle(id: str, data: Toggle, db: Database):
    watch = editable(db, id)
    watch.active = data.active
    db.add(
        Event(
            user_id=owner(),
            message=("Resumed " if data.active else "Paused ")
            + watch.criteria["objective"],
        )
    )
    return {"id": id}


@app.delete("/watches/{id}")
def remove(id: str, db: Database):
    watch = editable(db, id)
    db.add(
        Event(user_id=owner(), message="Deleted watch · " + watch.criteria["objective"])
    )
    db.delete(watch)
    return {"id": id}


def enqueue(db, c, watch_id=None):
    check(c)
    if c.confirmed_only or c.use_availability:
        window = load_window(db, owner())
        if not window or window.end <= now():
            raise HTTPException(
                422, "Confirm a future availability window before searching."
            )
    run = Run(user_id=owner(), watch_id=watch_id, criteria=c.model_dump(mode="json"))
    db.add(run)
    try:
        db.flush()
    except IntegrityError:
        raise HTTPException(409, "This watch is already running.") from None
    log(db, run, "Queued · " + c.objective)
    return {"id": run.id}


@app.post("/watches/{id}/run", status_code=202)
def run_watch(id: str, db: Database):
    watch = editable(db, id)
    if not watch.active:
        raise HTTPException(409, "Resume the watch first.")
    return enqueue(db, Criteria.model_validate(watch.criteria), id)


@app.post("/discover", status_code=202)
def discover(c: Criteria, db: Database):
    return enqueue(db, c)


@app.put("/availability")
def confirm(db: Database, data: Availability | None = None):
    db.execute(delete(Window).where(Window.user_id == owner()))
    if data:
        db.add(Window(user_id=owner(), start=data.start, end=data.end))
    db.add(
        Event(
            user_id=owner(),
            message="Confirmed availability." if data else "Cleared availability.",
        )
    )
    return {"ok": True}


@app.put("/events/{id}/save")
def save(id: str, data: Toggle, db: Database):
    row = owned(db, Opportunity, id)
    existing = db.get(Saved, (owner(), id))
    if data.active and not existing:
        row.dismissed = False
        db.add(Saved(user_id=owner(), opportunity_id=id))
    if not data.active and existing:
        db.delete(existing)
    return {"ok": True}


@app.put("/events/{id}/dismiss")
def dismiss(id: str, data: Toggle, db: Database):
    row = owned(db, Opportunity, id)
    row.dismissed = data.active
    if data.active:
        db.execute(
            delete(Saved).where(Saved.user_id == owner(), Saved.opportunity_id == id)
        )
    return {"ok": True}


@app.get("/state")
def state(db: Database):
    # Keep status and discovered IDs consistent if a worker commits mid-refresh.
    if db.get_bind().dialect.name == "postgresql":
        db.connection(execution_options={"isolation_level": "REPEATABLE READ"})
    user = owner()

    def query(model):
        return select(model).where(model.user_id == user)

    def iso(value):
        return as_utc(value) if value else None

    found = {}
    for rid, oid in db.execute(
        select(Discovery.run_id, Discovery.opportunity_id)
        .join(Run)
        .where(Run.user_id == user)
    ):
        found.setdefault(rid, []).append(oid)
    return dict(
        mode=settings.offday_mode,
        name=db.get(User, user).name,
        preferences=db.get(Preferences, user).data,
        availability=load_window(db, user),
        watches=[
            dict(id=w.id, active=w.active, **w.criteria)
            for w in db.scalars(query(Watch).order_by(Watch.created.desc()))
        ],
        runs=[
            dict(
                id=r.id,
                watch_id=r.watch_id,
                criteria=r.criteria,
                status=r.status,
                created=iso(r.created),
                started=iso(r.started),
                finished=iso(r.finished),
                error=r.error,
                found=found.get(r.id, []),
            )
            for r in db.scalars(query(Run).order_by(Run.created.desc()))
        ],
        events=[
            dict(id=o.id, **o.data, verified=iso(o.verified), dismissed=o.dismissed)
            for o in db.scalars(
                query(Opportunity).order_by(Opportunity.verified.desc())
            )
        ],
        saved=list(
            db.scalars(select(Saved.opportunity_id).where(Saved.user_id == user))
        ),
        activity=[
            dict(id=e.id, at=iso(e.created), message=e.message, run_id=e.run_id)
            for e in db.scalars(query(Event).order_by(Event.created.desc()).limit(100))
        ],
    )
