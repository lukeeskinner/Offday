import asyncio
from datetime import datetime, time, timedelta
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine

import agent
import provider
import worker
from api import app
from db import Base, Session, engine, settings
from domain import ZONE, Availability, Criteria, Listing, evaluate, today

day = today() + timedelta(days=5)
start = datetime.combine(day, time(19), ZONE)
criteria = Criteria(
    objective="Live music under $50",
    category="live music",
    location="Salt Lake City",
    start=day,
    end=day,
    budget=50,
)
payload = criteria.model_dump(mode="json")
listing = Listing(
    title="Show",
    venue="Hall",
    city="Salt Lake City",
    price=35,
    starts=start,
    ends=start + timedelta(hours=2),
    link="https://example.org/show",
)


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "offday_mode", "mock")
    test_engine = create_engine("sqlite:///" + str(tmp_path / "test.sqlite"))
    Base.metadata.create_all(test_engine)
    Session.configure(bind=test_engine)
    with TestClient(app, headers={"x-offday": "1"}) as client:
        yield client
    Session.configure(bind=engine)
    test_engine.dispose()


def test_clarification_and_validation(client):
    assert (
        "location"
        in client.post("/interpret", json={"text": "find jazz"}).json()["missing"]
    )
    draft = client.post(
        "/interpret",
        json={
            "text": "Find me live music in Salt Lake City this weekend for under $50."
        },
    ).json()
    assert draft["draft"]["budget"] == 50 and not draft["missing"]
    for invalid in [
        {"budget": -1},
        {"end": "2000-01-01"},
        {"location": " "},
        {"category": ""},
    ]:
        assert client.post("/watches", json=payload | invalid).status_code == 422
    assert (
        client.post("/discover", json=payload | {"confirmed_only": True}).status_code
        == 422
    )


def test_lifecycle_and_persistence(client, monkeypatch):
    watch = client.post("/watches", json=payload).json()["id"]
    url = "/watches/" + watch
    client.patch(url, json={"active": False})
    assert client.post(url + "/run").status_code == 409
    client.patch(url, json={"active": True})
    assert client.put(url, json=payload | {"frequency": "Daily"}).status_code == 200
    monkeypatch.setattr(agent, "discover", AsyncMock(return_value=[listing, listing]))
    for _ in range(2):
        job = client.post(url + "/run").json()["id"]
        assert client.get("/state").json()["runs"][0]["status"] == "queued"
        assert client.post(url + "/run").status_code == 409
        assert worker.claim() == job
        assert worker.claim() is None
        assert client.get("/state").json()["runs"][0]["status"] == "running"
        asyncio.run(worker.execute(job))
        state = client.get("/state").json()
        assert len(state["events"]) == 1
        assert state["runs"][0]["status"] == "completed"
        assert len(state["runs"][0]["found"]) == 1
    event = state["events"][0]["id"]
    client.put("/events/" + event + "/save", json={"active": True})
    client.delete(url)
    with TestClient(app) as reopened:
        state = reopened.get("/state").json()
        assert (
            state["saved"] == [event]
            and len(state["runs"]) == 2
            and not state["watches"]
        )


def test_filter():
    window = Availability(start=start, end=start + timedelta(hours=2))
    assert evaluate(listing, criteria, window)
    for change in [
        {"price": 51},
        {"price": None},
        {"starts": start - timedelta(days=1)},
        {"ends": start + timedelta(hours=4)},
        {"city": "Denver"},
    ]:
        assert not evaluate(listing.model_copy(update=change), criteria, window)
    assert not evaluate(
        listing, criteria.model_copy(update={"confirmed_only": True}), None
    )
    assert evaluate(
        listing.model_copy(update={"price": None}),
        criteria.model_copy(update={"budget": None}),
        None,
    )


def test_failure(client, monkeypatch):
    monkeypatch.setattr(
        agent,
        "discover",
        AsyncMock(side_effect=provider.ProviderError("Search unavailable")),
    )
    client.post("/discover", json=payload)
    asyncio.run(worker.execute(worker.claim()))
    state = client.get("/state").json()
    assert state["runs"][0]["status"] == "failed"
    assert state["runs"][0]["error"] == "Search unavailable"
    assert state["events"] == []


def test_serpapi(monkeypatch):
    row = {
        "date": {
            "start_date": day.strftime("%b %-d"),
            "when": "Sat, 7:00 PM – 9:00 PM",
        },
        "title": "Live Jazz",
        "link": "https://example.org/live",
        "address": ["Hall", "Salt Lake City, UT"],
    }
    assert provider.parse_result(row, criteria).price is None
    assert provider.parse_result(row | {"price": "$25.50"}, criteria).price == 25.5
    monkeypatch.setattr(settings, "offday_mode", "live")
    monkeypatch.setattr(settings, "serpapi_api_key", SecretStr("fake"))
    get = AsyncMock(side_effect=httpx.ReadTimeout("failed"))
    monkeypatch.setattr(httpx.AsyncClient, "get", get)
    with pytest.raises(provider.ProviderError, match="SerpApi timed out"):
        asyncio.run(provider.search(criteria))
    assert get.await_count == 2


def test_model_cannot_forge_events(monkeypatch):
    monkeypatch.setattr(settings, "offday_mode", "live")
    monkeypatch.setattr(provider, "search", AsyncMock(return_value=[listing]))

    async def invoke(prompt, tools):
        assert tools[2]()[0]["title"] == listing.title
        return {"indices": [0, 3, -1, True, {"price": 0}]}

    monkeypatch.setattr(agent, "invoke", invoke)
    assert asyncio.run(agent.discover(criteria, {}, None)) == [listing]


def test_confirm_then_clear(client):
    window = Availability(start=start, end=start + timedelta(hours=3))
    assert client.put("/availability", json=window.model_dump(mode="json")).is_success
    assert client.get("/state").json()["availability"]
    assert client.put(
        "/availability", content="null", headers={"Content-Type": "application/json"}
    ).is_success
    assert client.get("/state").json()["availability"] is None


def test_live_weekend(monkeypatch):
    monkeypatch.setattr(settings, "offday_mode", "live")
    monkeypatch.setattr(
        agent,
        "invoke",
        AsyncMock(return_value={"start": "2001-01-01", "end": "2001-01-02"}),
    )
    draft = asyncio.run(agent.extract("Jazz this weekend"))
    assert draft["start"].weekday() == 5
    assert draft["end"] == draft["start"] + timedelta(days=1)
    assert today() <= draft["end"] <= today() + timedelta(days=6)


def test_ticket_link(monkeypatch):
    monkeypatch.setattr(settings, "offday_mode", "live")
    monkeypatch.setattr(settings, "serpapi_api_key", SecretStr("test"))
    row = {
        "title": "Jazz",
        "date": {"start_date": day.strftime("%b %-d"), "when": "7:30 PM"},
        "ticket_info": [{"link": "https://example.org/ticket"}],
        "address": ["Hall", "Salt Lake City, UT"],
        "price": "$20",
        "extracted_price": 20,
    }
    response = httpx.Response(
        200,
        request=httpx.Request("GET", "https://example.org"),
        json={"events_results": [{}, row]},
    )
    monkeypatch.setattr(httpx.AsyncClient, "get", AsyncMock(return_value=response))
    (event,) = asyncio.run(provider.search(criteria))
    assert str(event.link) == "https://example.org/ticket" and event.price == 20
    no_booking = provider.parse_result(
        row | {"ticket_info": [], "thumbnail": "invalid thumbnail"}, criteria
    )
    assert no_booking.link is None and no_booking.image is None
    assert evaluate(no_booking, criteria, None)
    assert provider.parse_result(row | {"price": "€20"}, criteria).price is None
    assert not evaluate(
        event,
        criteria.model_copy(update={"confirmed_only": True}),
        Availability(start=start, end=start + timedelta(hours=3)),
    )


def test_timeout(client, monkeypatch):
    monkeypatch.setattr(agent, "discover", AsyncMock(side_effect=TimeoutError))
    client.post("/discover", json=payload)
    asyncio.run(worker.execute(worker.claim()))
    run = client.get("/state").json()["runs"][0]
    assert run["status"] == "failed" and "timed out" in run["error"]


def test_no_google_events_is_an_empty_search(monkeypatch):
    monkeypatch.setattr(settings, "offday_mode", "live")
    monkeypatch.setattr(settings, "serpapi_api_key", SecretStr("test"))
    response = httpx.Response(
        200,
        request=httpx.Request("GET", "https://example.org"),
        json={"error": "Google hasn't returned any results for this query."},
    )
    get = AsyncMock(return_value=response)
    monkeypatch.setattr(httpx.AsyncClient, "get", get)
    assert asyncio.run(provider.search(criteria)) == []
    assert get.await_args.kwargs["params"]["q"] == "live music in Salt Lake City"


def test_search_defaults_and_filter_precedence(client, monkeypatch):
    monkeypatch.setattr(
        agent,
        "extract",
        AsyncMock(
            return_value={
                "objective": "Utah Jazz Games",
                "category": "Utah Jazz games",
                "confirmed_only": None,
                "frequency": None,
                "start": day.isoformat(),
                "end": day.isoformat(),
                "date_phrase": "December 26",
            }
        ),
    )
    text = {"text": "Utah Jazz Games"}
    initial = client.post("/interpret", json=text | {"filters": {}}).json()
    assert initial["missing"] == []
    assert initial["draft"]["location"] == "Salt Lake City"
    assert initial["draft"]["category"] == "Utah Jazz games"
    assert initial["draft"]["start"] == today().isoformat()
    assert initial["draft"]["end"] == (today() + timedelta(days=29)).isoformat()
    assert initial["draft"]["budget"] is None
    assert client.post("/discover", json=initial["draft"]).status_code == 202

    agent.extract.return_value = initial["draft"] | {
        "location": "Denver",
        "budget": 75,
        "start": day.isoformat(),
        "end": day.isoformat(),
    }
    agent.extract.return_value["date_phrase"] = "this Friday"
    text["text"] += " this Friday"
    explicit = client.post("/interpret", json=text | {"filters": {}}).json()["draft"]
    assert explicit["location"] == "Denver"
    assert explicit["budget"] == 75
    assert explicit["start"] == day.isoformat()
    edited = client.post(
        "/interpret",
        json=text
        | {
            "filters": {
                "location": "Ogden",
                "budget": None,
                "dates": "upcoming",
            }
        },
    ).json()["draft"]
    assert edited["location"] == "Ogden"
    assert edited["budget"] is None
    assert edited["start"] == today().isoformat()


def test_one_time_availability_is_opt_in_but_legacy_watches_keep_window(
    client, monkeypatch
):
    monkeypatch.setattr(agent, "discover", AsyncMock(return_value=[listing]))
    confirmed = payload | {"confirmed_only": True, "use_availability": True}
    assert client.post("/discover", json=confirmed).status_code == 422

    window = Availability(
        start=start + timedelta(hours=3), end=start + timedelta(hours=5)
    )
    assert client.put("/availability", json=window.model_dump(mode="json")).is_success
    one_time = client.post("/discover", json=payload | {"use_availability": False})
    watch = client.post("/watches", json=payload).json()["id"]
    old_watch = client.post(f"/watches/{watch}/run")
    availability_search = client.post("/discover", json=confirmed)
    for request, expected_matches in [
        (one_time, 1),
        (old_watch, 0),
        (availability_search, 0),
    ]:
        assert request.status_code == 202
        job = worker.claim()
        assert job == request.json()["id"]
        asyncio.run(worker.execute(job))
        run = next(
            row for row in client.get("/state").json()["runs"] if row["id"] == job
        )
        assert run["status"] == "completed"
        assert len(run["found"]) == expected_matches


def test_jazz_booking_links_match_game_and_date(monkeypatch):
    games = [
        listing.model_copy(
            update={
                "title": f"{team} at Utah Jazz",
                "venue": "Delta Center",
                "link": None,
                "event_token": team,
            }
        )
        for team in ("Indiana Pacers", "Boston Celtics", "LA Clippers")
    ]
    ticket = "https://www.ticketmaster.com/pacers-at-utah-jazz/event/example"

    async def get(_client, url, *, params):
        assert url == "https://serpapi.com/search.json"
        assert params["engine"] == "google_event_details"
        team = params["event_token"]
        if team == "LA Clippers":
            raise httpx.ReadTimeout("offline")
        date = day if team == "Indiana Pacers" else day + timedelta(days=1)
        return httpx.Response(
            200,
            request=httpx.Request("GET", url),
            json={
                "event_details": {
                    "title": f"{team} at Utah Jazz",
                    "date": {"start_date": date.strftime("%b %-d"), "when": "7:00 PM"},
                    "venue": {"name": "Delta Center"},
                    "ticket_info": [{"link": ticket}],
                }
            },
        )

    monkeypatch.setattr(httpx.AsyncClient, "get", get)
    matched, wrong_date, offline = asyncio.run(
        provider.resolve_booking_links(games, criteria, None)
    )
    assert str(matched.link) == ticket and matched.link_kind == "tickets"
    assert "event_token" not in matched.model_dump()
    for event in (wrong_date, offline):
        assert str(event.link) == "https://www.nba.com/jazz/tickets/single"
        assert event.link_kind == "team"
    assert not provider.matches_details(
        matched,
        {
            "title": "Boston Celtics at Utah Jazz",
            "date": {"start_date": day.strftime("%b %-d")},
        },
    )


def test_venue_fallback_is_labelled_as_a_website():
    event = Listing.model_validate(
        listing.model_dump()
        | {
            "link": None,
            "venue_url": "https://example.org/venue",
        }
    )
    (resolved,) = asyncio.run(provider.resolve_booking_links([event], criteria, None))
    assert str(resolved.link) == "https://example.org/venue"
    assert resolved.link_kind == "venue"
