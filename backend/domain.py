import re
from datetime import date, datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator

ZONE = ZoneInfo("America/Denver")


def today():
    return datetime.now(ZONE).date()


class Criteria(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True, extra="forbid", allow_inf_nan=False
    )
    objective: str = Field(min_length=3, max_length=400)
    location: str = Field(min_length=2, max_length=100)
    category: str = Field(min_length=2, max_length=80)
    start: date
    end: date
    budget: float | None = Field(default=None, gt=0, le=100000)
    confirmed_only: bool = False
    use_availability: bool | None = None
    frequency: Literal["Daily", "Weekly"] = "Weekly"

    @model_validator(mode="after")
    def validate_range(self):
        if self.end < self.start or (self.end - self.start).days > 90:
            raise ValueError("Choose an ordered date range of at most 91 days.")
        return self


class Availability(BaseModel):
    start: datetime
    end: datetime

    @model_validator(mode="after")
    def validate_window(self):
        if not self.start.tzinfo or not self.end.tzinfo or self.end <= self.start:
            raise ValueError("Confirm a valid time window.")
        return self


class Listing(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, str_strip_whitespace=True)
    title: str = Field(min_length=1)
    city: str
    venue: str
    starts: datetime
    ends: datetime | None = None
    price: float | None = Field(default=None, ge=0)
    link: HttpUrl | None = None
    link_kind: Literal["tickets", "team", "venue"] | None = None
    event_token: str | None = Field(default=None, exclude=True, repr=False)
    venue_url: HttpUrl | None = Field(default=None, exclude=True, repr=False)
    image: HttpUrl | None = None

    @property
    def fingerprint(self):
        return "|".join(
            [self.title.casefold(), self.city.casefold(), self.starts.isoformat()]
        )


def evaluate(item: Listing, c: Criteria, window: Availability | None):
    if item.city.casefold() != c.location.split(",")[0].strip().casefold():
        return False
    if not c.start <= item.starts.astimezone(ZONE).date() <= c.end:
        return False
    if item.starts <= datetime.now(ZONE):
        return False
    if c.budget is not None and (item.price is None or item.price > c.budget):
        return False
    if item.ends and item.ends <= item.starts:
        return False
    if window and (
        item.starts < window.start
        or item.starts >= window.end
        or (item.ends and item.ends > window.end)
    ):
        return False
    if c.confirmed_only and (not window or not item.ends):
        return False
    return True


def mock_extract(text):
    start = today() + timedelta(days=(5 - today().weekday()) % 7)
    price = re.search(r"(?:under |below |\$)\$?(\d+(?:\.\d+)?)", text, re.IGNORECASE)
    city = re.search(
        r"\bin (.+?)(?= this | next | for | under |[.!?]|$)", text, re.IGNORECASE
    )
    category = next(
        (
            v
            for v in [
                "utah jazz games",
                "live music",
                "jazz",
                "comedy",
                "outdoors",
                "music",
            ]
            if v in text.lower()
        ),
        "",
    )
    weekend = "weekend" in text.lower()
    return dict(
        objective=text,
        category=category,
        location=city.group(1) if city else "",
        start=start if weekend else "",
        end=start + timedelta(days=1) if weekend else "",
        date_phrase="weekend" if weekend else None,
        budget=float(price[1]) if price else None,
        frequency="Daily" if "daily" in text.lower() else "Weekly",
        confirmed_only="confirmed" in text.lower(),
    )
