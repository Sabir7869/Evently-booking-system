from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.event import ensure_utc


class BookingCreate(BaseModel):
    """Request payload for booking tickets for an event."""

    tickets: int = Field(..., ge=1)


class EventSeatsAdd(BaseModel):
    """Admin request payload for incrementing an event's available seats."""

    seats_to_add: int = Field(..., ge=1)


class BookingResponse(BaseModel):
    """Booking representation returned by the API."""

    id: int
    user_id: int
    event_id: int
    tickets: int
    total_price: Decimal
    booked_at: datetime
    status: str

    model_config = ConfigDict(from_attributes=True)

    @field_validator("booked_at")
    @classmethod
    def normalize_booked_at_utc(cls, value: datetime) -> datetime:
        return ensure_utc(value)


class EventAttendeeResponse(BaseModel):
    """Minimal attendee booking summary returned to event admins."""

    booking_id: int
    user_name: str
    tickets: int
    booked_at: datetime
    status: str

    model_config = ConfigDict(from_attributes=True)

    @field_validator("booked_at")
    @classmethod
    def normalize_attendee_booked_at_utc(cls, value: datetime) -> datetime:
        return ensure_utc(value)
