from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.models.event import Event
from app.models.user import User


@pytest.fixture()
def admin_headers(db_session: Session) -> dict[str, str]:
    """Create an ADMIN user directly in the test DB and return Bearer headers."""
    admin = User(
        name="Admin User",
        email="admin@example.com",
        password_hash=hash_password("adminpassword123"),
        role="ADMIN",
    )
    db_session.add(admin)
    db_session.commit()
    db_session.refresh(admin)
    token = create_access_token(subject=admin.id)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def user_headers(db_session: Session) -> dict[str, str]:
    """Create a standard USER directly in the test DB and return Bearer headers."""
    user = User(
        name="Regular User",
        email="user@example.com",
        password_hash=hash_password("userpassword123"),
        role="USER",
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    token = create_access_token(subject=user.id)
    return {"Authorization": f"Bearer {token}"}


def _future_iso(days: int = 10, hour: int = 18) -> str:
    dt = (datetime.now(timezone.utc) + timedelta(days=days)).replace(
        hour=hour, minute=0, second=0, microsecond=0
    )
    return dt.isoformat()


def _event_payload(**overrides) -> dict:
    payload = {
        "event_code": "EVT-001",
        "name": "Symphony Night",
        "venue": "Grand Hall",
        "category": "Music",
        "event_datetime": _future_iso(days=10),
        "ticket_price": "49.50",
        "available_seats": 100,
    }
    payload.update(overrides)
    return payload


def test_create_event_by_admin_success(
    client: TestClient,
    admin_headers: dict[str, str],
) -> None:
    response = client.post("/api/events", json=_event_payload(), headers=admin_headers)
    assert response.status_code == 201
    data = response.json()
    assert data["event_code"] == "EVT-001"
    assert data["name"] == "Symphony Night"
    assert data["venue"] == "Grand Hall"
    assert data["category"] == "Music"
    assert data["ticket_price"] == "49.50"
    assert data["available_seats"] == 100
    assert "id" in data
    assert "created_at" in data


def test_create_event_rejected_for_normal_user(
    client: TestClient,
    user_headers: dict[str, str],
) -> None:
    response = client.post("/api/events", json=_event_payload(), headers=user_headers)
    assert response.status_code == 403


def test_create_event_rejected_when_unauthenticated(client: TestClient) -> None:
    response = client.post("/api/events", json=_event_payload())
    assert response.status_code == 401


def test_create_event_rejects_duplicate_event_code(
    client: TestClient,
    admin_headers: dict[str, str],
) -> None:
    first = client.post("/api/events", json=_event_payload(), headers=admin_headers)
    assert first.status_code == 201

    duplicate = client.post(
        "/api/events",
        json=_event_payload(name="Another Event"),
        headers=admin_headers,
    )
    assert duplicate.status_code == 409


def test_create_event_rejects_past_date(
    client: TestClient,
    admin_headers: dict[str, str],
) -> None:
    past_dt = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    response = client.post(
        "/api/events",
        json=_event_payload(event_datetime=past_dt),
        headers=admin_headers,
    )
    assert response.status_code == 422


def test_create_event_rejects_negative_price_and_seats(
    client: TestClient,
    admin_headers: dict[str, str],
) -> None:
    neg_price = client.post(
        "/api/events",
        json=_event_payload(event_code="EVT-NEG-PRICE", ticket_price="-10.00"),
        headers=admin_headers,
    )
    assert neg_price.status_code == 422

    neg_seats = client.post(
        "/api/events",
        json=_event_payload(event_code="EVT-NEG-SEATS", available_seats=-5),
        headers=admin_headers,
    )
    assert neg_seats.status_code == 422


def _get_or_create_seed_admin(db_session: Session) -> User:
    existing = db_session.query(User).filter(User.role == "ADMIN").first()
    if existing is not None:
        return existing
    admin = User(
        name="Seed Admin",
        email="seed-admin@example.com",
        password_hash=hash_password("adminpassword123"),
        role="ADMIN",
    )
    db_session.add(admin)
    db_session.commit()
    db_session.refresh(admin)
    return admin


def test_public_event_listing_only_returns_upcoming_events(
    client: TestClient,
    db_session: Session,
    admin_headers: dict[str, str],
) -> None:
    seed_admin = _get_or_create_seed_admin(db_session)
    # Seed one past event directly in DB to verify listing excludes past events.
    past_event = Event(
        event_code="EVT-PAST",
        name="Past Gala",
        venue="Old Theater",
        category="Theater",
        event_datetime=datetime.now(timezone.utc) - timedelta(days=2),
        ticket_price=Decimal("25.00"),
        available_seats=50,
        created_by=seed_admin.id,
    )
    db_session.add(past_event)
    db_session.commit()

    created = client.post("/api/events", json=_event_payload(), headers=admin_headers)
    assert created.status_code == 201

    listing = client.get("/api/events")
    assert listing.status_code == 200
    events = listing.json()
    assert len(events) == 1
    assert events[0]["event_code"] == "EVT-001"


def test_get_event_details_and_404(
    client: TestClient,
    admin_headers: dict[str, str],
) -> None:
    created = client.post("/api/events", json=_event_payload(), headers=admin_headers)
    event_id = created.json()["id"]

    detail = client.get(f"/api/events/{event_id}")
    assert detail.status_code == 200
    assert detail.json()["event_code"] == "EVT-001"

    missing = client.get("/api/events/99999")
    assert missing.status_code == 404


def test_update_event_by_admin_and_validation(
    client: TestClient,
    admin_headers: dict[str, str],
    user_headers: dict[str, str],
) -> None:
    created = client.post("/api/events", json=_event_payload(), headers=admin_headers)
    event_id = created.json()["id"]

    # Non-admin rejected
    forbidden = client.put(
        f"/api/events/{event_id}",
        json={"ticket_price": "60.00"},
        headers=user_headers,
    )
    assert forbidden.status_code == 403

    # Modifying available_seats via PUT is rejected with 422
    seats_update = client.put(
        f"/api/events/{event_id}",
        json={"available_seats": 80},
        headers=admin_headers,
    )
    assert seats_update.status_code == 422

    # Invalid update rejected (negative price and explicit null)
    invalid = client.put(
        f"/api/events/{event_id}",
        json={"ticket_price": "-1.00"},
        headers=admin_headers,
    )
    assert invalid.status_code == 422

    null_field = client.put(
        f"/api/events/{event_id}",
        json={"name": None},
        headers=admin_headers,
    )
    assert null_field.status_code == 422

    # Valid partial update preserves existing available_seats (100)
    updated = client.put(
        f"/api/events/{event_id}",
        json={"name": "Symphony Encore", "ticket_price": "75.00"},
        headers=admin_headers,
    )
    assert updated.status_code == 200
    data = updated.json()
    assert data["name"] == "Symphony Encore"
    assert data["ticket_price"] == "75.00"
    assert data["available_seats"] == 100

    # Non-existent event returns 404
    missing = client.put(
        "/api/events/99999",
        json={"name": "Missing"},
        headers=admin_headers,
    )
    assert missing.status_code == 404


def test_delete_event_by_admin(
    client: TestClient,
    admin_headers: dict[str, str],
    user_headers: dict[str, str],
) -> None:
    created = client.post("/api/events", json=_event_payload(), headers=admin_headers)
    event_id = created.json()["id"]

    forbidden = client.delete(f"/api/events/{event_id}", headers=user_headers)
    assert forbidden.status_code == 403

    deleted = client.delete(f"/api/events/{event_id}", headers=admin_headers)
    assert deleted.status_code == 204

    after = client.get(f"/api/events/{event_id}")
    assert after.status_code == 404

    missing = client.delete("/api/events/99999", headers=admin_headers)
    assert missing.status_code == 404


def test_search_and_combined_filters(
    client: TestClient,
    admin_headers: dict[str, str],
) -> None:
    day5 = (datetime.now(timezone.utc) + timedelta(days=5)).replace(
        hour=19, minute=0, second=0, microsecond=0
    )
    day12 = (datetime.now(timezone.utc) + timedelta(days=12)).replace(
        hour=20, minute=0, second=0, microsecond=0
    )

    events_to_create = [
        _event_payload(
            event_code="EVT-JAZZ",
            name="Jazz Under Stars",
            venue="Grand Hall",
            category="Music",
            event_datetime=day5.isoformat(),
            ticket_price="30.00",
        ),
        _event_payload(
            event_code="EVT-ROCK",
            name="Rock Festival",
            venue="City Arena",
            category="Music",
            event_datetime=day12.isoformat(),
            ticket_price="120.00",
        ),
        _event_payload(
            event_code="EVT-TECH",
            name="Python Summit",
            venue="Grand Hall",
            category="Conference",
            event_datetime=day5.isoformat(),
            ticket_price="80.00",
        ),
    ]
    for payload in events_to_create:
        res = client.post("/api/events", json=payload, headers=admin_headers)
        assert res.status_code == 201

    # Search by name
    by_name = client.get("/api/events", params={"search": "jazz"})
    assert by_name.status_code == 200
    assert [e["event_code"] for e in by_name.json()] == ["EVT-JAZZ"]

    # Filter by category & venue
    by_cat_venue = client.get(
        "/api/events",
        params={"category": "music", "venue": "grand hall"},
    )
    assert by_cat_venue.status_code == 200
    assert [e["event_code"] for e in by_cat_venue.json()] == ["EVT-JAZZ"]

    # Filter by price range
    by_price = client.get(
        "/api/events",
        params={"min_price": "50", "max_price": "100"},
    )
    assert by_price.status_code == 200
    assert [e["event_code"] for e in by_price.json()] == ["EVT-TECH"]

    # Combined filters: venue + date + min_price + max_price
    combined = client.get(
        "/api/events",
        params={
            "venue": "Grand Hall",
            "date": day5.date().isoformat(),
            "min_price": "20",
            "max_price": "50",
            "search": "Stars",
        },
    )
    assert combined.status_code == 200
    assert [e["event_code"] for e in combined.json()] == ["EVT-JAZZ"]


def test_events_default_pagination_returns_at_most_10(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_admin = _get_or_create_seed_admin(db_session)
    base_dt = datetime.now(timezone.utc) + timedelta(days=2)
    for i in range(15):
        db_session.add(
            Event(
                event_code=f"EVT-PAGE-{i:02d}",
                name=f"Upcoming Event {i:02d}",
                venue="Main Hall",
                category="Music",
                event_datetime=base_dt + timedelta(hours=i),
                ticket_price=Decimal("25.00"),
                available_seats=50,
                created_by=seed_admin.id,
            )
        )
    db_session.commit()

    response = client.get("/api/events")
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 10
    assert data[0]["event_code"] == "EVT-PAGE-00"
    assert data[-1]["event_code"] == "EVT-PAGE-09"


def test_events_custom_limit_and_skip_with_deterministic_tie_breaking(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_admin = _get_or_create_seed_admin(db_session)
    # Share identical event_datetime across records to verify deterministic id ordering.
    shared_dt = datetime.now(timezone.utc) + timedelta(days=3)
    for i in range(6):
        db_session.add(
            Event(
                event_code=f"EVT-TIE-{i:02d}",
                name=f"Tie Event {i:02d}",
                venue="Main Hall",
                category="Music",
                event_datetime=shared_dt,
                ticket_price=Decimal("20.00"),
                available_seats=40,
                created_by=seed_admin.id,
            )
        )
    db_session.commit()

    page1 = client.get("/api/events", params={"skip": 0, "limit": 2})
    assert page1.status_code == 200
    assert [e["event_code"] for e in page1.json()] == ["EVT-TIE-00", "EVT-TIE-01"]

    page2 = client.get("/api/events", params={"skip": 2, "limit": 2})
    assert page2.status_code == 200
    assert [e["event_code"] for e in page2.json()] == ["EVT-TIE-02", "EVT-TIE-03"]

    page3 = client.get("/api/events", params={"skip": 4, "limit": 5})
    assert page3.status_code == 200
    assert [e["event_code"] for e in page3.json()] == ["EVT-TIE-04", "EVT-TIE-05"]


def test_events_pagination_with_search_and_category_filters(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_admin = _get_or_create_seed_admin(db_session)
    base_dt = datetime.now(timezone.utc) + timedelta(days=4)
    records = [
        ("EVT-M1", "Summer Jazz 1", "Music", 1),
        ("EVT-C1", "Summer Tech 1", "Conference", 2),
        ("EVT-M2", "Summer Jazz 2", "Music", 3),
        ("EVT-M3", "Winter Rock", "Music", 4),
        ("EVT-M4", "Summer Jazz 3", "Music", 5),
    ]
    for code, name, cat, offset_hours in records:
        db_session.add(
            Event(
                event_code=code,
                name=name,
                venue="Arena",
                category=cat,
                event_datetime=base_dt + timedelta(hours=offset_hours),
                ticket_price=Decimal("35.00"),
                available_seats=50,
                created_by=seed_admin.id,
            )
        )
    db_session.commit()

    filtered = client.get(
        "/api/events",
        params={"search": "jazz", "category": "Music", "skip": 1, "limit": 2},
    )
    assert filtered.status_code == 200
    assert [e["event_code"] for e in filtered.json()] == ["EVT-M2", "EVT-M4"]


def test_events_invalid_pagination_params_return_422(client: TestClient) -> None:
    neg_skip = client.get("/api/events", params={"skip": -1})
    assert neg_skip.status_code == 422

    zero_limit = client.get("/api/events", params={"limit": 0})
    assert zero_limit.status_code == 422

    over_limit = client.get("/api/events", params={"limit": 101})
    assert over_limit.status_code == 422


def test_add_event_seats_integrity_error_does_not_claim_duplicate_code(
    client: TestClient,
    db_session: Session,
    admin_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from fastapi import HTTPException
    from sqlalchemy.exc import IntegrityError
    from app.routers import events as events_router

    created = client.post("/api/events", json=_event_payload(), headers=admin_headers)
    assert created.status_code == 201
    event_id = created.json()["id"]

    event_obj = db_session.get(Event, event_id)
    assert event_obj is not None

    rollback_called = False
    original_rollback = db_session.rollback

    def tracked_rollback() -> None:
        nonlocal rollback_called
        rollback_called = True
        original_rollback()

    def failing_commit() -> None:
        raise IntegrityError("stmt", {}, Exception("constraint failed"))

    monkeypatch.setattr(db_session, "rollback", tracked_rollback)
    monkeypatch.setattr(db_session, "commit", failing_commit)

    with pytest.raises(HTTPException) as exc_info:
        events_router._commit_event(
            db_session,
            event_obj,
            conflict_detail="Could not update available seats due to a constraint conflict",
        )

    assert exc_info.value.status_code == 409
    assert "Event code already exists" not in exc_info.value.detail
    assert rollback_called is True
