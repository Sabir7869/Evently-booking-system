from collections.abc import Generator
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import NullPool

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent


def _normalize_postgres_url(url: str) -> str:
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg2://" + url[len("postgresql://") :]
    return url


class DatabaseSettings(BaseSettings):
    """Database configuration loaded from env vars, backend/.env, or root .env.local."""

    DATABASE_URL: str = "postgresql+psycopg2://localhost:5432/event_booking"
    DATABASE_URL_UNPOOLED: str | None = None

    model_config = SettingsConfigDict(
        env_file=(BACKEND_DIR / ".env", ROOT_DIR / ".env.local"),
        extra="ignore",
    )

    @field_validator("DATABASE_URL")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        return _normalize_postgres_url(value.strip())

    @field_validator("DATABASE_URL_UNPOOLED")
    @classmethod
    def normalize_unpooled_url(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return _normalize_postgres_url(value.strip())


settings = DatabaseSettings()

is_sqlite = settings.DATABASE_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if is_sqlite else {}
pool_kwargs = (
    {}
    if is_sqlite
    else {
        "pool_size": 5,
        "max_overflow": 10,
        "pool_recycle": 300,
    }
)

engine = create_engine(
    settings.DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True,
    **pool_kwargs,
)

# Neon schema/DDL/migration operations should use the direct (unpooled) connection
# string when provided, avoiding PgBouncer transaction-mode session limitations.
unpooled_engine = (
    create_engine(
        settings.DATABASE_URL_UNPOOLED,
        poolclass=NullPool,
        pool_pre_ping=True,
    )
    if settings.DATABASE_URL_UNPOOLED
    and settings.DATABASE_URL_UNPOOLED != settings.DATABASE_URL
    and not settings.DATABASE_URL_UNPOOLED.startswith("sqlite")
    else engine
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Base class for SQLAlchemy ORM models."""


def get_db() -> Generator[Session, None, None]:
    """Yield a database session and ensure it is closed after the request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
