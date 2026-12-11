from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.models.booking import Booking
from app.models.event import Event
from app.models.user import User


def _create_user_and_headers(
    db_session: Session,
    *,
    name: str,
    email: str,
    role: str = "USER",
) -> tuple[User, dict[str, str]]:
    user = User(
        name=name,
        email=email,
        password_hash=hash_password("strongpassword123"),
        role=role,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    token = create_access_token(subject=user.id)
    return user, {"Authorization": f"Bearer {token}"}


def _create_event(
    db_session: Session,
    *,
    event_code: str = "EVT-BOOK-1",
    name: str = "Concert Live",
    days_from_now: int = 7,
    ticket_price: Decimal = Decimal("49.50"),
    available_seats: int = 10,
    created_by: int | None = None,
) -> Event:
    creator_id = created_by
    if creator_id is None:
        seed_admin = db_session.query(User).filter(User.role == "ADMIN").first()
        if seed_admin is None:
            seed_admin = User(
                name="Seed Event Owner",
                email="seed-owner@example.com",
                password_hash=hash_password("strongpassword123"),
                role="ADMIN",
            )
            db_session.add(seed_admin)
            db_session.commit()
            db_session.refresh(seed_admin)
        creator_id = seed_admin.id

    event = Event(
        event_code=event_code,
        name=name,
        venue="Main Arena",
        category="Music",
        event_datetime=datetime.now(timezone.utc) + timedelta(days=days_from_now),
        ticket_price=ticket_price,
        available_seats=available_seats,
        created_by=creator_id,
    )
    db_session.add(event)
    db_session.commit()
    db_session.refresh(event)
    return event


def test_book_event_requires_authentication(
    client: TestClient,
    db_session: Session,
) -> None:
    event = _create_event(db_session)
    response = client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 2},
    )
    assert response.status_code == 401


def test_book_event_success_deducts_seats_and_snapshots_price(
    client: TestClient,
    db_session: Session,
) -> None:
    user, headers = _create_user_and_headers(
        db_session, name="Alice", email="alice@example.com"
    )
    event = _create_event(
        db_session,
        ticket_price=Decimal("49.50"),
        available_seats=10,
    )

    response = client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 2},
        headers=headers,
    )
    assert response.status_code == 201
    data = response.json()
    assert data["user_id"] == user.id
    assert data["event_id"] == event.id
    assert data["tickets"] == 2
    assert data["total_price"] == "99.00"
    assert data["status"] == "CONFIRMED"
    assert "id" in data
    assert "booked_at" in data

    db_session.refresh(event)
    assert event.available_seats == 8


@pytest.mark.parametrize("bad_tickets", [0, -1])
def test_book_event_rejects_non_positive_tickets(
    client: TestClient,
    db_session: Session,
    bad_tickets: int,
) -> None:
    _, headers = _create_user_and_headers(
        db_session, name="Alice", email="alice@example.com"
    )
    event = _create_event(db_session, available_seats=10)

    response = client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": bad_tickets},
        headers=headers,
    )
    assert response.status_code == 422


def test_book_event_missing_event_returns_404(
    client: TestClient,
    db_session: Session,
) -> None:
    _, headers = _create_user_and_headers(
        db_session, name="Alice", email="alice@example.com"
    )
    response = client.post(
        "/api/events/99999/book",
        json={"tickets": 1},
        headers=headers,
    )
    assert response.status_code == 404


def test_book_event_rejects_past_event(
    client: TestClient,
    db_session: Session,
) -> None:
    _, headers = _create_user_and_headers(
        db_session, name="Alice", email="alice@example.com"
    )
    past_event = _create_event(
        db_session,
        event_code="EVT-PAST-BOOK",
        days_from_now=-2,
        available_seats=10,
    )

    response = client.post(
        f"/api/events/{past_event.id}/book",
        json={"tickets": 2},
        headers=headers,
    )
    assert response.status_code == 400

    db_session.refresh(past_event)
    assert past_event.available_seats == 10


def test_book_event_rejects_insufficient_seats(
    client: TestClient,
    db_session: Session,
) -> None:
    _, headers = _create_user_and_headers(
        db_session, name="Alice", email="alice@example.com"
    )
    event = _create_event(db_session, available_seats=3)

    response = client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 4},
        headers=headers,
    )
    assert response.status_code == 400

    db_session.refresh(event)
    assert event.available_seats == 3
    bookings = db_session.execute(select(Booking)).scalars().all()
    assert bookings == []


def test_get_my_bookings_scoped_to_authenticated_user(
    client: TestClient,
    db_session: Session,
) -> None:
    _, alice_headers = _create_user_and_headers(
        db_session, name="Alice", email="alice@example.com"
    )
    _, bob_headers = _create_user_and_headers(
        db_session, name="Bob", email="bob@example.com"
    )
    event = _create_event(db_session, available_seats=10)

    r1 = client.post(
        f"/api/events/{event.id}/book", json={"tickets": 2}, headers=alice_headers
    )
    r2 = client.post(
        f"/api/events/{event.id}/book", json={"tickets": 3}, headers=bob_headers
    )
    assert r1.status_code == 201
    assert r2.status_code == 201

    alice_list = client.get("/api/bookings/my", headers=alice_headers)
    assert alice_list.status_code == 200
    alice_data = alice_list.json()
    assert len(alice_data) == 1
    assert alice_data[0]["id"] == r1.json()["id"]
    assert alice_data[0]["tickets"] == 2

    bob_list = client.get("/api/bookings/my", headers=bob_headers)
    assert bob_list.status_code == 200
    bob_data = bob_list.json()
    assert len(bob_data) == 1
    assert bob_data[0]["id"] == r2.json()["id"]


def test_cancel_booking_by_owner_restores_seats_and_keeps_record(
    client: TestClient,
    db_session: Session,
) -> None:
    _, headers = _create_user_and_headers(
        db_session, name="Alice", email="alice@example.com"
    )
    event = _create_event(db_session, available_seats=10)

    booked = client.post(
        f"/api/events/{event.id}/book", json={"tickets": 4}, headers=headers
    )
    assert booked.status_code == 201
    booking_id = booked.json()["id"]

    cancelled = client.post(
        f"/api/bookings/{booking_id}/cancel", headers=headers
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "CANCELLED"

    db_session.refresh(event)
    assert event.available_seats == 10

    stored = db_session.get(Booking, booking_id)
    assert stored is not None
    assert stored.status == "CANCELLED"


def test_cancel_booking_by_non_owner_rejected(
    client: TestClient,
    db_session: Session,
) -> None:
    _, alice_headers = _create_user_and_headers(
        db_session, name="Alice", email="alice@example.com"
    )
    _, bob_headers = _create_user_and_headers(
        db_session, name="Bob", email="bob@example.com"
    )
    event = _create_event(db_session, available_seats=10)

    booked = client.post(
        f"/api/events/{event.id}/book", json={"tickets": 3}, headers=alice_headers
    )
    booking_id = booked.json()["id"]

    forbidden = client.post(
        f"/api/bookings/{booking_id}/cancel", headers=bob_headers
    )
    assert forbidden.status_code == 403

    db_session.refresh(event)
    assert event.available_seats == 7
    stored = db_session.get(Booking, booking_id)
    assert stored is not None
    assert stored.status == "CONFIRMED"


def test_cancel_booking_double_cancel_prevented(
    client: TestClient,
    db_session: Session,
) -> None:
    _, headers = _create_user_and_headers(
        db_session, name="Alice", email="alice@example.com"
    )
    event = _create_event(db_session, available_seats=10)

    booked = client.post(
        f"/api/events/{event.id}/book", json={"tickets": 3}, headers=headers
    )
    booking_id = booked.json()["id"]

    first_cancel = client.post(
        f"/api/bookings/{booking_id}/cancel", headers=headers
    )
    assert first_cancel.status_code == 200

    second_cancel = client.post(
        f"/api/bookings/{booking_id}/cancel", headers=headers
    )
    assert second_cancel.status_code == 409

    db_session.refresh(event)
    assert event.available_seats == 10


def test_cancel_booking_after_event_start_rejected(
    client: TestClient,
    db_session: Session,
) -> None:
    user, headers = _create_user_and_headers(
        db_session, name="Alice", email="alice@example.com"
    )
    past_event = _create_event(
        db_session,
        event_code="EVT-STARTED",
        days_from_now=-1,
        available_seats=5,
    )
    booking = Booking(
        user_id=user.id,
        event_id=past_event.id,
        tickets=2,
        total_price=Decimal("99.00"),
        status="CONFIRMED",
    )
    db_session.add(booking)
    db_session.commit()
    db_session.refresh(booking)

    response = client.post(
        f"/api/bookings/{booking.id}/cancel", headers=headers
    )
    assert response.status_code == 400

    db_session.refresh(past_event)
    assert past_event.available_seats == 5
    db_session.refresh(booking)
    assert booking.status == "CONFIRMED"


def test_admin_add_seats_increments_and_validates(
    client: TestClient,
    db_session: Session,
) -> None:
    _, admin_headers = _create_user_and_headers(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    _, user_headers = _create_user_and_headers(
        db_session, name="User", email="user@example.com", role="USER"
    )
    event = _create_event(db_session, available_seats=10)

    # Unauthenticated rejected
    unauth = client.patch(
        f"/api/events/{event.id}/seats", json={"seats_to_add": 5}
    )
    assert unauth.status_code == 401

    # Non-admin rejected
    forbidden = client.patch(
        f"/api/events/{event.id}/seats",
        json={"seats_to_add": 5},
        headers=user_headers,
    )
    assert forbidden.status_code == 403

    # Non-positive increment rejected
    invalid = client.patch(
        f"/api/events/{event.id}/seats",
        json={"seats_to_add": 0},
        headers=admin_headers,
    )
    assert invalid.status_code == 422

    # Admin increments existing seats (10 + 20 = 30, not overwritten to 20)
    added = client.patch(
        f"/api/events/{event.id}/seats",
        json={"seats_to_add": 20},
        headers=admin_headers,
    )
    assert added.status_code == 200
    assert added.json()["available_seats"] == 30

    db_session.refresh(event)
    assert event.available_seats == 30

    # Missing event returns 404
    missing = client.patch(
        "/api/events/99999/seats",
        json={"seats_to_add": 5},
        headers=admin_headers,
    )
    assert missing.status_code == 404


def test_delete_event_rejected_when_confirmed_or_cancelled_booking_exists(
    client: TestClient,
    db_session: Session,
) -> None:
    _, admin_headers = _create_user_and_headers(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    _, user_headers = _create_user_and_headers(
        db_session, name="Alice", email="alice@example.com", role="USER"
    )
    event = _create_event(db_session, available_seats=10)

    booked = client.post(
        f"/api/events/{event.id}/book", json={"tickets": 2}, headers=user_headers
    )
    assert booked.status_code == 201
    booking_id = booked.json()["id"]

    # Confirmed booking blocks deletion
    delete_confirmed = client.delete(
        f"/api/events/{event.id}", headers=admin_headers
    )
    assert delete_confirmed.status_code == 409

    # Cancel the booking; cancelled booking must also block deletion to preserve history
    cancelled = client.post(
        f"/api/bookings/{booking_id}/cancel", headers=user_headers
    )
    assert cancelled.status_code == 200

    delete_cancelled = client.delete(
        f"/api/events/{event.id}", headers=admin_headers
    )
    assert delete_cancelled.status_code == 409


def test_list_event_attendees_admin_only_and_privacy(
    client: TestClient,
    db_session: Session,
) -> None:
    _, admin_headers = _create_user_and_headers(
        db_session, name="Admin Owner", email="admin@example.com", role="ADMIN"
    )
    _, alice_headers = _create_user_and_headers(
        db_session, name="Alice Buyer", email="alice@example.com", role="USER"
    )
    _, bob_headers = _create_user_and_headers(
        db_session, name="Bob Booker", email="bob@example.com", role="USER"
    )
    event = _create_event(db_session, available_seats=10)
    empty_event = _create_event(
        db_session, event_code="EVT-EMPTY", name="Empty Event", available_seats=20
    )

    # Unauthenticated -> 401
    unauth = client.get(f"/api/events/{event.id}/attendees")
    assert unauth.status_code == 401

    # Regular USER -> 403
    forbidden = client.get(
        f"/api/events/{event.id}/attendees", headers=alice_headers
    )
    assert forbidden.status_code == 403

    # Empty event returns empty list for admin
    empty_res = client.get(
        f"/api/events/{empty_event.id}/attendees", headers=admin_headers
    )
    assert empty_res.status_code == 200
    assert empty_res.json() == []

    # Missing event -> 404, invalid ID -> 422
    missing = client.get("/api/events/99999/attendees", headers=admin_headers)
    assert missing.status_code == 404
    invalid = client.get("/api/events/abc/attendees", headers=admin_headers)
    assert invalid.status_code == 422

    # Alice books 2 tickets (CONFIRMED), Bob books 3 tickets then cancels (CANCELLED)
    b1 = client.post(
        f"/api/events/{event.id}/book", json={"tickets": 2}, headers=alice_headers
    )
    b2 = client.post(
        f"/api/events/{event.id}/book", json={"tickets": 3}, headers=bob_headers
    )
    assert b1.status_code == 201
    assert b2.status_code == 201
    cancel_b2 = client.post(
        f"/api/bookings/{b2.json()['id']}/cancel", headers=bob_headers
    )
    assert cancel_b2.status_code == 200

    attendees_res = client.get(
        f"/api/events/{event.id}/attendees", headers=admin_headers
    )
    assert attendees_res.status_code == 200
    attendees = attendees_res.json()
    assert len(attendees) == 2

    by_booking_id = {item["booking_id"]: item for item in attendees}
    assert by_booking_id[b1.json()["id"]]["user_name"] == "Alice Buyer"
    assert by_booking_id[b1.json()["id"]]["tickets"] == 2
    assert by_booking_id[b1.json()["id"]]["status"] == "CONFIRMED"

    assert by_booking_id[b2.json()["id"]]["user_name"] == "Bob Booker"
    assert by_booking_id[b2.json()["id"]]["tickets"] == 3
    assert by_booking_id[b2.json()["id"]]["status"] == "CANCELLED"

    # Never expose sensitive or unnecessary user fields
    for item in attendees:
        assert set(item.keys()) == {
            "booking_id",
            "user_name",
            "tickets",
            "booked_at",
            "status",
        }
