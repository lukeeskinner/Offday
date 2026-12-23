from datetime import UTC, datetime
from pathlib import Path
from typing import Literal
from uuid import uuid4

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
    create_engine,
    text,
)
from sqlalchemy.orm import DeclarativeBase, sessionmaker


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env", extra="ignore"
    )
    database_url: str = "postgresql+psycopg://offday:offday@127.0.0.1:5432/offday"
    offday_mode: Literal["mock", "live"] = "mock"
    aws_region: str = "us-east-2"
    bedrock_model_id: str = "mistral.ministral-3-8b-instruct"
    serpapi_api_key: SecretStr = SecretStr("")


settings = Settings()
engine = create_engine(settings.database_url, pool_pre_ping=True)
Session = sessionmaker(engine, expire_on_commit=False)


def now():
    return datetime.now(UTC)


def uid():
    return str(uuid4())


def owner():
    return "development-" + settings.offday_mode


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)


class Preferences(Base):
    __tablename__ = "preferences"
    user_id = Column(ForeignKey("users.id"), primary_key=True)
    data = Column(JSON, nullable=False)


class Window(Base):
    __tablename__ = "availability_windows"
    id = Column(String, primary_key=True, default=uid)
    user_id = Column(ForeignKey("users.id"), nullable=False, unique=True)
    start = Column(DateTime(timezone=True), nullable=False)
    end = Column(DateTime(timezone=True), nullable=False)


class Watch(Base):
    __tablename__ = "watches"
    id = Column(String, primary_key=True, default=uid)
    user_id = Column(ForeignKey("users.id"), nullable=False)
    criteria = Column(JSON, nullable=False)
    active = Column(Boolean, default=True, nullable=False)
    created = Column(DateTime(timezone=True), default=now, nullable=False)


class Run(Base):
    __tablename__ = "agent_runs"
    id = Column(String, primary_key=True, default=uid)
    user_id = Column(ForeignKey("users.id"), nullable=False)
    watch_id = Column(ForeignKey("watches.id", ondelete="SET NULL"))
    criteria = Column(JSON, nullable=False)
    status = Column(String, default="queued", nullable=False)
    created = Column(DateTime(timezone=True), default=now, nullable=False)
    started = Column(DateTime(timezone=True))
    finished = Column(DateTime(timezone=True))
    error = Column(String)
    __table_args__ = (
        Index(
            "one_pending_watch",
            "watch_id",
            unique=True,
            postgresql_where=text("status IN ('queued','running')"),
            sqlite_where=text("status IN ('queued','running')"),
        ),
    )


class Event(Base):
    __tablename__ = "activity_events"
    id = Column(String, primary_key=True, default=uid)
    user_id = Column(ForeignKey("users.id"), nullable=False)
    run_id = Column(ForeignKey("agent_runs.id"))
    created = Column(DateTime(timezone=True), default=now, nullable=False)
    message = Column(String, nullable=False)


class Opportunity(Base):
    __tablename__ = "opportunities"
    id = Column(String, primary_key=True, default=uid)
    user_id = Column(ForeignKey("users.id"), nullable=False)
    fingerprint = Column(String, nullable=False)
    data = Column(JSON, nullable=False)
    verified = Column(DateTime(timezone=True), default=now, nullable=False)
    dismissed = Column(Boolean, default=False, nullable=False)
    __table_args__ = (UniqueConstraint("user_id", "fingerprint"),)


class Discovery(Base):
    __tablename__ = "discoveries"
    run_id = Column(ForeignKey("agent_runs.id"), primary_key=True)
    opportunity_id = Column(ForeignKey("opportunities.id"), primary_key=True)


class Saved(Base):
    __tablename__ = "saved_opportunities"
    user_id = Column(ForeignKey("users.id"), primary_key=True)
    opportunity_id = Column(ForeignKey("opportunities.id"), primary_key=True)


def seed():
    with Session.begin() as db:
        if not db.get(User, owner()):
            db.add(User(id=owner(), name="Luke"))
            db.flush()
            db.add(
                Preferences(
                    user_id=owner(),
                    data={
                        "city": "Salt Lake City",
                        "interests": ["live music", "outdoors", "comedy"],
                        "budget": 300,
                        "timezone": "America/Denver",
                    },
                )
            )
