from datetime import datetime, timezone
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


def ensure_utc(value: datetime) -> datetime:
    """Normalize a datetime to timezone-aware UTC."""
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _strip_non_empty(value: str) -> str:
    stripped = value.strip()
    if not stripped:
        raise ValueError("Field cannot be blank")
    return stripped


class EventCreate(BaseModel):
    """Request payload for creating an event (admin only)."""

    event_code: str = Field(..., min_length=1, max_length=100)
    name: str = Field(..., min_length=1, max_length=255)
    venue: str = Field(..., min_length=1, max_length=255)
    category: str = Field(..., min_length=1, max_length=100)
    event_datetime: datetime
    ticket_price: Decimal = Field(
        ..., ge=Decimal("0"), max_digits=10, decimal_places=2
    )
    available_seats: int = Field(..., ge=0)

    @field_validator("event_code", "name", "venue", "category")
    @classmethod
    def validate_non_blank(cls, value: str) -> str:
        return _strip_non_empty(value)

    @field_validator("event_datetime")
    @classmethod
    def validate_future_datetime(cls, value: datetime) -> datetime:
        normalized = ensure_utc(value)
        if normalized <= datetime.now(timezone.utc):
            raise ValueError("event_datetime must be in the future")
        return normalized


class EventUpdate(BaseModel):
    """Request payload for updating event details (excludes seat inventory)."""

    model_config = ConfigDict(extra="forbid")

    event_code: str | None = Field(default=None, min_length=1, max_length=100)
    name: str | None = Field(default=None, min_length=1, max_length=255)
    venue: str | None = Field(default=None, min_length=1, max_length=255)
    category: str | None = Field(default=None, min_length=1, max_length=100)
    event_datetime: datetime | None = None
    ticket_price: Decimal | None = Field(
        default=None, ge=Decimal("0"), max_digits=10, decimal_places=2
    )

    @field_validator("event_code", "name", "venue", "category")
    @classmethod
    def validate_optional_non_blank(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _strip_non_empty(value)

    @field_validator("event_datetime")
    @classmethod
    def validate_optional_future_datetime(
        cls, value: datetime | None
    ) -> datetime | None:
        if value is None:
            return None
        normalized = ensure_utc(value)
        if normalized <= datetime.now(timezone.utc):
            raise ValueError("event_datetime must be in the future")
        return normalized

    @model_validator(mode="after")
    def reject_explicit_nulls(self) -> "EventUpdate":
        for field_name in self.model_fields_set:
            if getattr(self, field_name) is None:
                raise ValueError(f"{field_name} cannot be null")
        return self


class EventResponse(BaseModel):
    """Public event representation returned by the API."""

    id: int
    event_code: str
    name: str
    venue: str
    category: str
    event_datetime: datetime
    ticket_price: Decimal
    available_seats: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @field_validator("event_datetime", "created_at")
    @classmethod
    def normalize_utc_output(cls, value: datetime) -> datetime:
        return ensure_utc(value)
