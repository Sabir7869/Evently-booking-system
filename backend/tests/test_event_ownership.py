from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.models.booking import Booking
from app.models.event import Event
from app.models.user import User


def _create_user(
    db_session: Session,
    *,
    name: str,
    email: str,
    role: str,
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


def _future_iso(days: int = 7) -> str:
    return (
        (datetime.now(timezone.utc) + timedelta(days=days))
        .replace(hour=19, minute=0, second=0, microsecond=0)
        .isoformat()
    )


def _event_payload(**overrides) -> dict:
    payload = {
        "event_code": "EVT-OWN-1",
        "name": "Organizer Showcase",
        "venue": "Main Arena",
        "category": "Music",
        "event_datetime": _future_iso(days=7),
        "ticket_price": "50.00",
        "available_seats": 40,
    }
    payload.update(overrides)
    return payload


def test_create_event_role_permissions_and_server_assigned_created_by(
    client: TestClient,
    db_session: Session,
) -> None:
    admin, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    org1, org1_headers = _create_user(
        db_session, name="Org One", email="org1@example.com", role="ORGANIZER"
    )
    _, user_headers = _create_user(
        db_session, name="User", email="user@example.com", role="USER"
    )

    # Unauthenticated -> 401; USER -> 403
    assert client.post("/api/events", json=_event_payload()).status_code == 401
    assert (
        client.post(
            "/api/events", json=_event_payload(), headers=user_headers
        ).status_code
        == 403
    )

    # ADMIN creates an event
    admin_res = client.post(
        "/api/events",
        json=_event_payload(event_code="EVT-ADMIN-1"),
        headers=admin_headers,
    )
    assert admin_res.status_code == 201
    admin_event = db_session.scalar(
        select(Event).where(Event.id == admin_res.json()["id"])
    )
    assert admin_event is not None
    assert admin_event.created_by == admin.id

    # ORGANIZER creates an event; spoofed created_by must be ignored
    org_res = client.post(
        "/api/events",
        json=_event_payload(
            event_code="EVT-ORG-1",
            created_by=admin.id,
        ),
        headers=org1_headers,
    )
    assert org_res.status_code == 201
    org_event = db_session.scalar(
        select(Event).where(Event.id == org_res.json()["id"])
    )
    assert org_event is not None
    assert org_event.created_by == org1.id


def test_managed_events_listing_scoping_pagination_and_permissions(
    client: TestClient,
    db_session: Session,
) -> None:
    admin, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    org1, org1_headers = _create_user(
        db_session, name="Org One", email="org1@example.com", role="ORGANIZER"
    )
    org2, org2_headers = _create_user(
        db_session, name="Org Two", email="org2@example.com", role="ORGANIZER"
    )
    _, user_headers = _create_user(
        db_session, name="User", email="user@example.com", role="USER"
    )

    # Unauthenticated -> 401; USER -> 403
    assert client.get("/api/events/managed").status_code == 401
    assert (
        client.get("/api/events/managed", headers=user_headers).status_code == 403
    )

    # Seed upcoming and past events across owners
    events = [
        Event(
            event_code="EVT-M-ADMIN",
            name="Admin Event",
            venue="Hall A",
            category="Tech",
            event_datetime=datetime.now(timezone.utc) + timedelta(days=3),
            ticket_price=Decimal("20.00"),
            available_seats=10,
            created_by=admin.id,
        ),
        Event(
            event_code="EVT-M-ORG1-PAST",
            name="Org1 Past Event",
            venue="Hall B",
            category="Music",
            event_datetime=datetime.now(timezone.utc) - timedelta(days=2),
            ticket_price=Decimal("30.00"),
            available_seats=15,
            created_by=org1.id,
        ),
        Event(
            event_code="EVT-M-ORG1-UP",
            name="Org1 Upcoming Event",
            venue="Hall B",
            category="Music",
            event_datetime=datetime.now(timezone.utc) + timedelta(days=5),
            ticket_price=Decimal("35.00"),
            available_seats=25,
            created_by=org1.id,
        ),
        Event(
            event_code="EVT-M-ORG2-UP",
            name="Org2 Upcoming Event",
            venue="Hall C",
            category="Art",
            event_datetime=datetime.now(timezone.utc) + timedelta(days=8),
            ticket_price=Decimal("45.00"),
            available_seats=20,
            created_by=org2.id,
        ),
    ]
    db_session.add_all(events)
    db_session.commit()

    # ORGANIZER 1 sees only Org1's events; ORGANIZER 2 sees only Org2's events
    org1_list = client.get("/api/events/managed", headers=org1_headers)
    assert org1_list.status_code == 200
    assert [e["event_code"] for e in org1_list.json()] == [
        "EVT-M-ORG1-PAST",
        "EVT-M-ORG1-UP",
    ]

    org2_list = client.get("/api/events/managed", headers=org2_headers)
    assert org2_list.status_code == 200
    assert [e["event_code"] for e in org2_list.json()] == ["EVT-M-ORG2-UP"]

    # ADMIN sees all events; pagination works
    admin_list = client.get("/api/events/managed", headers=admin_headers)
    assert admin_list.status_code == 200
    assert [e["event_code"] for e in admin_list.json()] == [
        "EVT-M-ORG1-PAST",
        "EVT-M-ADMIN",
        "EVT-M-ORG1-UP",
        "EVT-M-ORG2-UP",
    ]

    paged = client.get(
        "/api/events/managed",
        params={"skip": 1, "limit": 2},
        headers=admin_headers,
    )
    assert paged.status_code == 200
    assert [e["event_code"] for e in paged.json()] == [
        "EVT-M-ADMIN",
        "EVT-M-ORG1-UP",
    ]

    assert (
        client.get(
            "/api/events/managed",
            params={"skip": -1},
            headers=admin_headers,
        ).status_code
        == 422
    )

    # Public listing still returns only upcoming events across all creators
    public_list = client.get("/api/events")
    assert public_list.status_code == 200
    assert [e["event_code"] for e in public_list.json()] == [
        "EVT-M-ADMIN",
        "EVT-M-ORG1-UP",
        "EVT-M-ORG2-UP",
    ]


def test_update_event_ownership_and_seat_field_protection(
    client: TestClient,
    db_session: Session,
) -> None:
    _, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    _, org1_headers = _create_user(
        db_session, name="Org One", email="org1@example.com", role="ORGANIZER"
    )
    _, org2_headers = _create_user(
        db_session, name="Org Two", email="org2@example.com", role="ORGANIZER"
    )
    _, user_headers = _create_user(
        db_session, name="User", email="user@example.com", role="USER"
    )

    created = client.post(
        "/api/events",
        json=_event_payload(event_code="EVT-UPD-1"),
        headers=org1_headers,
    )
    assert created.status_code == 201
    event_id = created.json()["id"]

    # USER and non-owning ORGANIZER 2 rejected with 403
    assert (
        client.put(
            f"/api/events/{event_id}",
            json={"name": "User Hijack"},
            headers=user_headers,
        ).status_code
        == 403
    )
    assert (
        client.put(
            f"/api/events/{event_id}",
            json={"name": "Org2 Hijack"},
            headers=org2_headers,
        ).status_code
        == 403
    )

    # Missing event -> 404 for ORGANIZER and ADMIN
    assert (
        client.put(
            "/api/events/99999",
            json={"name": "Missing"},
            headers=org1_headers,
        ).status_code
        == 404
    )

    # Modifying available_seats via PUT remains rejected with 422
    assert (
        client.put(
            f"/api/events/{event_id}",
            json={"available_seats": 100},
            headers=org1_headers,
        ).status_code
        == 422
    )

    # Owning ORGANIZER 1 updates own event
    org_update = client.put(
        f"/api/events/{event_id}",
        json={"name": "Org1 Updated"},
        headers=org1_headers,
    )
    assert org_update.status_code == 200
    assert org_update.json()["name"] == "Org1 Updated"

    # ADMIN can update any organizer's event
    admin_update = client.put(
        f"/api/events/{event_id}",
        json={"name": "Admin Override Update", "ticket_price": "65.00"},
        headers=admin_headers,
    )
    assert admin_update.status_code == 200
    assert admin_update.json()["name"] == "Admin Override Update"
    assert admin_update.json()["ticket_price"] == "65.00"


def test_delete_event_ownership_and_booking_protection(
    client: TestClient,
    db_session: Session,
) -> None:
    _, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    _, org1_headers = _create_user(
        db_session, name="Org One", email="org1@example.com", role="ORGANIZER"
    )
    _, org2_headers = _create_user(
        db_session, name="Org Two", email="org2@example.com", role="ORGANIZER"
    )
    _, user_headers = _create_user(
        db_session, name="Buyer", email="buyer@example.com", role="USER"
    )

    e1_id = client.post(
        "/api/events",
        json=_event_payload(event_code="EVT-DEL-ORG1"),
        headers=org1_headers,
    ).json()["id"]
    e2_id = client.post(
        "/api/events",
        json=_event_payload(event_code="EVT-DEL-ADMIN"),
        headers=org1_headers,
    ).json()["id"]
    e3_id = client.post(
        "/api/events",
        json=_event_payload(event_code="EVT-DEL-BOOKED"),
        headers=org1_headers,
    ).json()["id"]

    # Book tickets on e3_id
    book_res = client.post(
        f"/api/events/{e3_id}/book",
        json={"tickets": 2},
        headers=user_headers,
    )
    assert book_res.status_code == 201

    # USER -> 403; ORGANIZER 2 -> 403 (even on booked event, no 409 oracle)
    assert (
        client.delete(f"/api/events/{e1_id}", headers=user_headers).status_code
        == 403
    )
    assert (
        client.delete(f"/api/events/{e3_id}", headers=org2_headers).status_code
        == 403
    )

    # ORGANIZER 1 cannot delete own booked event -> 409; ADMIN also blocked -> 409
    assert (
        client.delete(f"/api/events/{e3_id}", headers=org1_headers).status_code
        == 409
    )
    assert (
        client.delete(f"/api/events/{e3_id}", headers=admin_headers).status_code
        == 409
    )

    # ORGANIZER 1 deletes own eligible event; ADMIN deletes another organizer's eligible event
    assert (
        client.delete(f"/api/events/{e1_id}", headers=org1_headers).status_code
        == 204
    )
    assert (
        client.delete(f"/api/events/{e2_id}", headers=admin_headers).status_code
        == 204
    )
    assert client.get(f"/api/events/{e1_id}").status_code == 404
    assert client.get(f"/api/events/{e2_id}").status_code == 404

    # Booking history on e3_id remains intact
    assert db_session.scalar(select(Booking).where(Booking.event_id == e3_id)) is not None


def test_manage_seats_ownership_and_validation(
    client: TestClient,
    db_session: Session,
) -> None:
    _, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    _, org1_headers = _create_user(
        db_session, name="Org One", email="org1@example.com", role="ORGANIZER"
    )
    _, org2_headers = _create_user(
        db_session, name="Org Two", email="org2@example.com", role="ORGANIZER"
    )
    _, user_headers = _create_user(
        db_session, name="User", email="user@example.com", role="USER"
    )

    event_id = client.post(
        "/api/events",
        json=_event_payload(event_code="EVT-SEATS-OWN", available_seats=10),
        headers=org1_headers,
    ).json()["id"]

    # USER and non-owning ORGANIZER 2 rejected -> 403
    assert (
        client.patch(
            f"/api/events/{event_id}/seats",
            json={"seats_to_add": 5},
            headers=user_headers,
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/events/{event_id}/seats",
            json={"seats_to_add": 5},
            headers=org2_headers,
        ).status_code
        == 403
    )

    # Owning ORGANIZER 1 adds seats -> 200 (10 + 5 = 15)
    org_seats = client.patch(
        f"/api/events/{event_id}/seats",
        json={"seats_to_add": 5},
        headers=org1_headers,
    )
    assert org_seats.status_code == 200
    assert org_seats.json()["available_seats"] == 15

    # ADMIN adds seats to any organizer's event -> 200 (15 + 10 = 25)
    admin_seats = client.patch(
        f"/api/events/{event_id}/seats",
        json={"seats_to_add": 10},
        headers=admin_headers,
    )
    assert admin_seats.status_code == 200
    assert admin_seats.json()["available_seats"] == 25


def test_attendees_ownership_permissions_and_privacy(
    client: TestClient,
    db_session: Session,
) -> None:
    _, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    _, org1_headers = _create_user(
        db_session, name="Org One", email="org1@example.com", role="ORGANIZER"
    )
    _, org2_headers = _create_user(
        db_session, name="Org Two", email="org2@example.com", role="ORGANIZER"
    )
    _, buyer_headers = _create_user(
        db_session, name="Alice Buyer", email="alice@example.com", role="USER"
    )

    e1_id = client.post(
        "/api/events",
        json=_event_payload(event_code="EVT-ATT-1"),
        headers=org1_headers,
    ).json()["id"]
    e2_id = client.post(
        "/api/events",
        json=_event_payload(event_code="EVT-ATT-2"),
        headers=org2_headers,
    ).json()["id"]

    assert (
        client.post(
            f"/api/events/{e1_id}/book", json={"tickets": 3}, headers=buyer_headers
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/events/{e2_id}/book", json={"tickets": 1}, headers=buyer_headers
        ).status_code
        == 201
    )

    # USER -> 403; ORGANIZER 2 on Org1's event -> 403; missing event -> 404
    assert (
        client.get(
            f"/api/events/{e1_id}/attendees", headers=buyer_headers
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/events/{e1_id}/attendees", headers=org2_headers
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/events/99999/attendees", headers=org1_headers
        ).status_code
        == 404
    )

    # ORGANIZER 1 sees attendees of own event without sensitive user data
    org1_att = client.get(
        f"/api/events/{e1_id}/attendees", headers=org1_headers
    )
    assert org1_att.status_code == 200
    rows = org1_att.json()
    assert len(rows) == 1
    assert rows[0]["user_name"] == "Alice Buyer"
    assert rows[0]["tickets"] == 3
    assert rows[0]["status"] == "CONFIRMED"
    assert set(rows[0].keys()) == {
        "booking_id",
        "user_name",
        "tickets",
        "booked_at",
        "status",
    }

    # ADMIN sees attendees of all events
    assert (
        len(
            client.get(
                f"/api/events/{e1_id}/attendees", headers=admin_headers
            ).json()
        )
        == 1
    )
    assert (
        len(
            client.get(
                f"/api/events/{e2_id}/attendees", headers=admin_headers
            ).json()
        )
        == 1
    )
