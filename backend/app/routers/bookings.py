from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import (
    ensure_event_owner_or_admin,
    get_current_user,
    require_event_manager,
)
from app.database import get_db
from app.models.booking import Booking
from app.models.event import Event
from app.models.user import User
from app.schemas.booking import (
    BookingCreate,
    BookingResponse,
    EventAttendeeResponse,
)
from app.schemas.event import ensure_utc

router = APIRouter(prefix="/api", tags=["bookings"])


@router.post(
    "/events/{event_id}/book",
    response_model=BookingResponse,
    status_code=status.HTTP_201_CREATED,
)
def book_event_tickets(
    event_id: int,
    payload: BookingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Booking:
    """Book tickets for an upcoming event atomically using row-level locking."""
    # Authentication already starts a transaction on `db`; lock the event row within it.
    event = db.execute(
        select(Event).where(Event.id == event_id).with_for_update()
    ).scalar_one_or_none()
    if event is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )

    if ensure_utc(event.event_datetime) <= datetime.now(timezone.utc):
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot book tickets for a past event",
        )

    if event.available_seats < payload.tickets:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Insufficient available seats",
        )

    total_price = (Decimal(event.ticket_price) * payload.tickets).quantize(
        Decimal("0.01")
    )
    event.available_seats -= payload.tickets

    booking = Booking(
        user_id=current_user.id,
        event_id=event.id,
        tickets=payload.tickets,
        total_price=total_price,
        status="CONFIRMED",
    )
    db.add(booking)

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(booking)
    return booking


@router.get(
    "/events/{event_id}/attendees",
    response_model=list[EventAttendeeResponse],
)
def list_event_attendees(
    event_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_event_manager),
) -> list[EventAttendeeResponse]:
    """Return attendee booking summaries for an event (owner or admin)."""
    event = db.execute(
        select(Event).where(Event.id == event_id)
    ).scalar_one_or_none()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )
    ensure_event_owner_or_admin(event, current_user)

    stmt = (
        select(
            Booking.id.label("booking_id"),
            User.name.label("user_name"),
            Booking.tickets,
            Booking.booked_at,
            Booking.status,
        )
        .join(Booking.user)
        .where(Booking.event_id == event_id)
        .order_by(Booking.booked_at.desc(), Booking.id.desc())
    )
    rows = db.execute(stmt).mappings().all()
    return [EventAttendeeResponse.model_validate(row) for row in rows]


@router.get("/bookings/my", response_model=list[BookingResponse])
def list_my_bookings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[Booking]:
    """Return all bookings belonging to the authenticated user."""
    stmt = (
        select(Booking)
        .where(Booking.user_id == current_user.id)
        .order_by(Booking.booked_at.desc(), Booking.id.desc())
    )
    return list(db.execute(stmt).scalars().all())


@router.post("/bookings/{booking_id}/cancel", response_model=BookingResponse)
def cancel_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Booking:
    """Cancel a confirmed booking before event start and restore seats atomically."""
    booking = db.execute(
        select(Booking).where(Booking.id == booking_id).with_for_update()
    ).scalar_one_or_none()
    if booking is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    if booking.user_id != current_user.id:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to cancel this booking",
        )

    if booking.status != "CONFIRMED":
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only confirmed bookings can be cancelled",
        )

    event = db.execute(
        select(Event).where(Event.id == booking.event_id).with_for_update()
    ).scalar_one_or_none()
    if event is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )

    if ensure_utc(event.event_datetime) <= datetime.now(timezone.utc):
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot cancel a booking after the event has started",
        )

    booking.status = "CANCELLED"
    event.available_seats += booking.tickets

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(booking)
    return booking


@router.get(
    "/events/{event_id}/attendees",
    response_model=list[EventAttendeeResponse],
)
def list_event_attendees(
    event_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_event_manager),
) -> list[EventAttendeeResponse]:
    """Return attendee booking summaries for an event (owner or admin)."""
    event = db.execute(
        select(Event).where(Event.id == event_id)
    ).scalar_one_or_none()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )
    ensure_event_owner_or_admin(event, current_user)

    stmt = (
        select(
            Booking.id.label("booking_id"),
            User.name.label("user_name"),
            Booking.tickets,
            Booking.booked_at,
            Booking.status,
        )
        .join(Booking.user)
        .where(Booking.event_id == event_id)
        .order_by(Booking.booked_at.desc(), Booking.id.desc())
    )
    rows = db.execute(stmt).mappings().all()
    return [EventAttendeeResponse.model_validate(row) for row in rows]
