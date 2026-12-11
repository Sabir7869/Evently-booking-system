from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic_settings import BaseSettings, SettingsConfigDict

import app.models  # noqa: F401 - register ORM models before create_all
from app.database import BACKEND_DIR, Base, engine, unpooled_engine
from app.routers import auth, bookings, events, organizers


class CorsSettings(BaseSettings):
    """CORS configuration loaded from environment variables or backend .env."""

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        extra="ignore",
    )


def parse_cors_origins(raw_origins: str) -> list[str]:
    """Parse comma-separated CORS origins and disallow unrestricted wildcards."""
    origins: list[str] = []
    for item in raw_origins.split(","):
        origin = item.strip()
        if not origin:
            continue
        if origin == "*":
            raise ValueError("Wildcard CORS origin '*' is not permitted")
        origins.append(origin)
    return origins


cors_settings = CorsSettings()


default_engine = engine


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Create database tables if they do not yet exist (using unpooled DDL engine when active)."""
    ddl_engine = engine if engine is not default_engine else unpooled_engine
    Base.metadata.create_all(bind=ddl_engine)
    yield


app = FastAPI(title="Event Ticket Booking System", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=parse_cors_origins(cors_settings.CORS_ORIGINS),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router)
app.include_router(events.router)
app.include_router(bookings.router)
app.include_router(organizers.router)


@app.get("/health")
def health_check() -> dict[str, str]:
    """Return service health status."""
    return {"status": "ok"}
