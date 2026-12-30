"""SQLAlchemy engine and session management supporting SQLite (dev) and PostgreSQL (prod)."""
from __future__ import annotations

from pathlib import Path
from typing import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    """Base declarative class for all SLATE ORM entities."""


def _ensure_sqlite_parent_dir(url: str) -> None:
    if url.startswith("sqlite:///") and ":memory:" not in url:
        raw_path = url[len("sqlite:///") :]
        if raw_path:
            Path(raw_path).resolve().parent.mkdir(parents=True, exist_ok=True)


def build_engine(database_url: str | None = None) -> Engine:
    settings = get_settings()
    url = database_url or settings.get_normalized_database_url()
    _ensure_sqlite_parent_dir(url)

    connect_args: dict = {}
    engine_kwargs: dict = {"pool_pre_ping": True}

    if url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    else:
        engine_kwargs["pool_size"] = 5
        engine_kwargs["max_overflow"] = 10

    eng = create_engine(url, connect_args=connect_args, **engine_kwargs)

    if url.startswith("sqlite"):
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragmas(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.close()

    return eng


engine = build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, class_=Session)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create tables if they do not exist (used for local startup and tests; Alembic manages prod migrations)."""
    from app.models import entities  # noqa: F401

    Base.metadata.create_all(bind=engine)
