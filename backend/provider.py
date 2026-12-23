import asyncio
import re
from datetime import datetime, time, timedelta

import httpx
from pydantic import HttpUrl, ValidationError

from db import settings
from domain import ZONE, Criteria, Listing, evaluate, today


class ProviderError(Exception):
    pass


def optional_url(value):
    try:
        return HttpUrl(value) if value else None
    except (ValidationError, TypeError):
        return None


def parse_result(row, c):
    date = row["date"]
    # Google's English results often omit the year. Accept a unique day in the requested interval.
    dates = [c.start + timedelta(days=i) for i in range((c.end - c.start).days + 1)]
    matches = [
        d
        for d in dates
        if date["start_date"].casefold().strip()
        in (
            d.strftime("%b %-d").casefold(),
            d.strftime("%b %-d, %Y").casefold(),
            d.isoformat(),
        )
    ]
    if len(matches) != 1:
        return None
    when = date["when"].replace(" ", " ").replace(" ", " ")
    if any(int(year) != matches[0].year for year in re.findall(r"\b20\d{2}\b", when)):
        return None
    times = re.findall(r"\b(\d{1,2})(?::(\d\d))?\s*([ap]m)\b", when, re.IGNORECASE)
    if not times or re.search(r"\d\s*[-–]\s*\d", when):
        return None

    def at(parts):
        h, m, ampm = parts
        if not 1 <= int(h) <= 12:
            raise ValueError()
        return datetime.combine(
            matches[0],
            time(int(h) % 12 + (12 if ampm.lower() == "pm" else 0), int(m or 0)),
            ZONE,
        )

    starts = at(times[0])
    ends = at(times[1]) if len(times) == 2 else None
    if ends and ends <= starts:
        ends += timedelta(days=1)
    city = c.location.split(",")[0].strip()
    if not any(
        re.search(r"(?i)(?:^|,\s*)" + re.escape(city) + r"(?=,|$)", line)
        for line in row["address"]
    ):
        return None
    price = None
    for value in (
        row.get("price"),
        *[t.get("price") for t in row.get("ticket_info") or []],
    ):
        match = re.fullmatch(
            r"(?:USD\s*)?\$(\d+(?:\.\d{1,2})?)", str(value), re.IGNORECASE
        )
        if match:
            price = float(match[1])
            break
        if str(value).lower() == "free":
            price = 0
            break
    if (
        price is None
        and not row.get("price")
        and type(row.get("extracted_price")) in (int, float)
    ):
        price = row["extracted_price"]
    tickets = (optional_url(t.get("link")) for t in row.get("ticket_info") or [])
    ticket = next((url for url in tickets if url is not None), None)
    return Listing(
        title=row["title"],
        venue=(row.get("venue") or {}).get("name") or row["address"][0],
        city=city,
        starts=starts,
        ends=ends,
        price=price,
        link=ticket or optional_url(row.get("link")),
        event_token=row.get("event_token"),
        venue_url=optional_url((row.get("venue") or {}).get("link")),
        image=optional_url(row.get("thumbnail")),
    )


def event_name(title: str) -> list[str]:
    words = re.findall(r"[a-z0-9]+", title.casefold())
    return sorted(
        word for word in words if word not in {"at", "vs", "versus", "tickets"}
    )


def matches_details(event: Listing, details: dict) -> bool:
    title = details.get("title")
    date = details.get("date") or {}
    if not isinstance(title, str) or event_name(title) != event_name(event.title):
        return False
    starts = event.starts.astimezone(ZONE)
    day = starts.strftime("%b %-d").casefold()
    listed_day = str(date.get("start_date", "")).strip().casefold()
    if listed_day not in {day, f"{day}, {starts.year}", starts.date().isoformat()}:
        return False
    when = str(date.get("when", ""))
    if any(int(year) != starts.year for year in re.findall(r"\b20\d{2}\b", when)):
        return False
    clock = re.search(r"\b(\d{1,2})(?::(\d\d))?\s*([ap]m)\b", when, re.I)
    if clock:
        hours = int(clock[1]) % 12 + (12 if clock[3].lower() == "pm" else 0)
        if (hours, int(clock[2] or 0)) != (starts.hour, starts.minute):
            return False
    venue = (details.get("venue") or {}).get("name")
    return not venue or event_name(venue) == event_name(event.venue)


def ticket_url(details: dict):
    for offer in details.get("ticket_info") or []:
        url = optional_url(offer.get("link"))
        if (
            url
            and url.scheme == "https"
            and url.host not in {"google.com", "www.google.com"}
        ):
            return url
    return None


def official_page(event: Listing, details: dict):
    venue = event.venue.casefold().strip()
    title = event.title.casefold()
    if (
        event.city.casefold() == "salt lake city"
        and venue == "delta center"
        and (title.endswith(" at utah jazz") or title.startswith("utah jazz vs"))
    ):
        return {
            "link": HttpUrl("https://www.nba.com/jazz/tickets/single"),
            "link_kind": "team",
        }
    for url in (
        optional_url((details.get("venue") or {}).get("link")),
        event.venue_url,
    ):
        if (
            url
            and url.scheme == "https"
            and url.host not in {"google.com", "www.google.com", "maps.google.com"}
        ):
            return {"link": url, "link_kind": "venue"}
    return {}


async def resolve_booking_links(events, criteria, window):
    # Bound calls per run. Keep links private to the provider until they are matched.
    async with httpx.AsyncClient(timeout=httpx.Timeout(9, connect=4)) as client:

        async def resolve(event, fetch_details):
            details = {}
            if fetch_details:
                try:
                    response = await client.get(
                        "https://serpapi.com/search.json",
                        params={
                            "engine": "google_event_details",
                            "event_token": event.event_token,
                            "api_key": settings.serpapi_api_key.get_secret_value(),
                        },
                    )
                    response.raise_for_status()
                    candidate = response.json().get("event_details")
                    if candidate and matches_details(event, candidate):
                        details = candidate
                except (httpx.HTTPError, ValueError, TypeError, AttributeError):
                    pass
            link = ticket_url(details)
            if link:
                return event.model_copy(update={"link": link, "link_kind": "tickets"})
            return event.model_copy(update=official_page(event, details))

        jobs = []
        work = {}
        remaining = 6
        for event in events:
            if (
                event.link is not None
                or not evaluate(event, criteria, window)
                or event.fingerprint in work
            ):
                continue
            fetch = bool(event.event_token and remaining)
            remaining -= int(fetch)
            work[event.fingerprint] = len(jobs)
            jobs.append(resolve(event, fetch))
        resolved = await asyncio.gather(*jobs)
    return [
        resolved[work[event.fingerprint]]
        if event.link is None and event.fingerprint in work
        else event
        for event in events
    ]


async def search(c: Criteria):
    if settings.offday_mode == "mock":
        day = max(c.start, today() + timedelta(days=1))
        rows = []
        for category, title, price, hour in [
            ("utah jazz games", "Sample Utah Jazz Home Game", 45, 19),
            ("live music jazz", "Evening Jazz", 35, 19),
            ("live music", "Acoustic Sessions", 65, 20),
            ("comedy", "Stand-up Showcase", None, 18),
            ("outdoors", "City Park Walk", 0, 10),
        ]:
            if (
                c.category.lower() not in category
                or c.location.lower().split(",")[0] != "salt lake city"
            ):
                continue
            start = datetime.combine(day, time(hour), ZONE)
            rows.append(
                Listing(
                    title=title,
                    venue="Sample venue",
                    city="Salt Lake City",
                    starts=start,
                    ends=start + timedelta(hours=2),
                    price=price,
                    link="https://example.com/events",
                )
            )
        return rows
    key = settings.serpapi_api_key.get_secret_value()
    if not key:
        raise ProviderError("Set SERPAPI_API_KEY in the backend environment.")
    params = {
        "engine": "google_events",
        "q": f"{c.category} in {c.location}",
        "gl": "us",
        "hl": "en",
        "api_key": key,
    }
    async with httpx.AsyncClient(timeout=httpx.Timeout(25, connect=5)) as client:
        for attempt in range(2):
            if attempt:
                await asyncio.sleep(0.5)
            try:
                response = await client.get(
                    "https://serpapi.com/search.json", params=params
                )
                if response.status_code >= 500 and not attempt:
                    continue
                response.raise_for_status()
                data = response.json()
                break
            except httpx.TimeoutException:
                if attempt:
                    raise ProviderError(
                        "SerpApi timed out. Try the search again."
                    ) from None
            except httpx.TransportError:
                if attempt:
                    raise ProviderError("SerpApi connection failed.") from None
            except (httpx.HTTPError, ValueError):
                raise ProviderError(
                    "SerpApi rejected the request or returned invalid data."
                ) from None
    if data.get("error") == "Google hasn't returned any results for this query.":
        return []
    if data.get("error"):
        raise ProviderError("SerpApi search failed. Check your key and quota.")
    rows = []
    for row in data.get("events_results", []):
        try:
            event = parse_result(row, c)
            if event:
                rows.append(event)
        except (
            ValidationError,
            KeyError,
            TypeError,
            ValueError,
            IndexError,
            AttributeError,
        ):
            continue
    return rows
