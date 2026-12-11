from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import ensure_event_owner_or_admin, require_event_manager
from app.database import get_db
from app.models.booking import Booking
from app.models.event import Event
from app.models.user import User
from app.schemas.booking import EventSeatsAdd
from app.schemas.event import EventCreate, EventResponse, EventUpdate

router = APIRouter(prefix="/api/events", tags=["events"])


def _get_event_or_404(db: Session, event_id: int) -> Event:
    event = db.query(Event).filter(Event.id == event_id).first()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )
    return event


def _commit_event(
    db: Session,
    event: Event,
    *,
    conflict_detail: str = "Event code already exists",
) -> Event:
    """Commit an event mutation, rolling back on any failure."""
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=conflict_detail,
        ) from exc
    except Exception:
        db.rollback()
        raise
    db.refresh(event)
    return event


def _has_existing_bookings(db: Session, event_id: int) -> bool:
    """Return True if any booking (confirmed or cancelled) references this event."""
    existing_id = db.execute(
        select(Booking.id).where(Booking.event_id == event_id).limit(1)
    ).scalar_one_or_none()
    return existing_id is not None


@router.get("", response_model=list[EventResponse])
def list_upcoming_events(
    search: str | None = Query(default=None),
    category: str | None = Query(default=None),
    venue: str | None = Query(default=None),
    event_date: date | None = Query(default=None, alias="date"),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    min_price: Decimal | None = Query(default=None, ge=Decimal("0")),
    max_price: Decimal | None = Query(default=None, ge=Decimal("0")),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
) -> list[Event]:
    """List upcoming events with optional filters and database-level pagination."""
    now_utc = datetime.now(timezone.utc)
    stmt = select(Event).where(Event.event_datetime >= now_utc)

    if search is not None and search.strip():
        stmt = stmt.where(Event.name.ilike(f"%{search.strip()}%"))

    if category is not None and category.strip():
        stmt = stmt.where(func.lower(Event.category) == category.strip().lower())

    if venue is not None and venue.strip():
        stmt = stmt.where(func.lower(Event.venue) == venue.strip().lower())

    if event_date is not None:
        day_start = datetime(
            event_date.year, event_date.month, event_date.day, tzinfo=timezone.utc
        )
        day_end = day_start + timedelta(days=1)
        stmt = stmt.where(
            Event.event_datetime >= day_start,
            Event.event_datetime < day_end,
        )

    if start_date is not None:
        range_start = datetime(
            start_date.year, start_date.month, start_date.day, tzinfo=timezone.utc
        )
        stmt = stmt.where(Event.event_datetime >= range_start)

    if end_date is not None:
        range_end = datetime(
            end_date.year, end_date.month, end_date.day, tzinfo=timezone.utc
        ) + timedelta(days=1)
        stmt = stmt.where(Event.event_datetime < range_end)

    if min_price is not None:
        stmt = stmt.where(Event.ticket_price >= min_price)

    if max_price is not None:
        stmt = stmt.where(Event.ticket_price <= max_price)

    stmt = (
        stmt.order_by(Event.event_datetime.asc(), Event.id.asc())
        .offset(skip)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all())


@router.get("/managed", response_model=list[EventResponse])
def list_managed_events(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_event_manager),
) -> list[Event]:
    """List events visible to the authenticated ADMIN or ORGANIZER."""
    stmt = select(Event)
    if current_user.role != "ADMIN":
        stmt = stmt.where(Event.created_by == current_user.id)

    stmt = (
        stmt.order_by(Event.event_datetime.asc(), Event.id.asc())
        .offset(skip)
        .limit(limit)
    )
    return list(db.execute(stmt).scalars().all())


@router.get("/{event_id}", response_model=EventResponse)
def get_event_details(event_id: int, db: Session = Depends(get_db)) -> Event:
    """Return details for a single event."""
    return _get_event_or_404(db, event_id)


@router.post("", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_event_manager),
) -> Event:
    """Create a new event (ADMIN or ORGANIZER)."""
    existing = (
        db.query(Event).filter(Event.event_code == payload.event_code).first()
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Event code already exists",
        )

    event = Event(**payload.model_dump(), created_by=current_user.id)
    db.add(event)
    return _commit_event(db, event)


@router.put("/{event_id}", response_model=EventResponse)
def update_event(
    event_id: int,
    payload: EventUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_event_manager),
) -> Event:
    """Update an existing event with row-level locking (owner or admin)."""
    event = db.execute(
        select(Event).where(Event.id == event_id).with_for_update()
    ).scalar_one_or_none()
    if event is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )

    try:
        ensure_event_owner_or_admin(event, current_user)
    except HTTPException:
        db.rollback()
        raise

    updates = payload.model_dump(exclude_unset=True)

    new_code = updates.get("event_code")
    if new_code is not None and new_code != event.event_code:
        duplicate = db.execute(
            select(Event.id).where(
                Event.event_code == new_code,
                Event.id != event_id,
            )
        ).scalar_one_or_none()
        if duplicate is not None:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Event code already exists",
            )

    for field, value in updates.items():
        setattr(event, field, value)

    return _commit_event(db, event)


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_event_manager),
) -> None:
    """Delete an event (owner or admin), rejecting deletion if bookings exist."""
    event = _get_event_or_404(db, event_id)
    ensure_event_owner_or_admin(event, current_user)
    if _has_existing_bookings(db, event_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete an event with existing bookings",
        )

    db.delete(event)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete an event with existing bookings",
        ) from exc


@router.patch("/{event_id}/seats", response_model=EventResponse)
def add_event_seats(
    event_id: int,
    payload: EventSeatsAdd,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_event_manager),
) -> Event:
    """Increment available seats for an event (owner or admin)."""
    event = db.execute(
        select(Event).where(Event.id == event_id).with_for_update()
    ).scalar_one_or_none()
    if event is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )

    try:
        ensure_event_owner_or_admin(event, current_user)
    except HTTPException:
        db.rollback()
        raise

    event.available_seats += payload.seats_to_add
    return _commit_event(
        db,
        event,
        conflict_detail="Could not update available seats due to a constraint conflict",
    )
