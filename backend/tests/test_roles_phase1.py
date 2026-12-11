from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.security import (
    ensure_event_owner_or_admin,
    hash_password,
    require_event_manager,
)
from app.models.event import Event
from app.models.organizer_application import OrganizerApplication
from app.models.user import User
from scripts.migrate_roles_and_ownership import migrate_roles_and_ownership


def _make_user(
    db_session: Session,
    *,
    name: str,
    email: str,
    role: str,
) -> User:
    user = User(
        name=name,
        email=email,
        password_hash=hash_password("strongpassword123"),
        role=role,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def test_register_cannot_assign_organizer_or_admin(
    client: TestClient,
    db_session: Session,
) -> None:
    for attempted_role in ("ORGANIZER", "ADMIN"):
        email = f"{attempted_role.lower()}@example.com"
        res = client.post(
            "/api/auth/register",
            json={
                "name": "Test Applicant",
                "email": email,
                "password": "strongpassword123",
                "role": attempted_role,
            },
        )
        assert res.status_code == 201
        assert res.json()["role"] == "USER"
        stored = db_session.query(User).filter(User.email == email).first()
        assert stored is not None
        assert stored.role == "USER"


def test_user_role_check_constraint_rejects_invalid_role(
    db_session: Session,
) -> None:
    bad_user = User(
        name="Invalid Role",
        email="badrole@example.com",
        password_hash=hash_password("strongpassword123"),
        role="SUPERADMIN",
    )
    db_session.add(bad_user)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_organizer_application_model_defaults_and_status_constraint(
    db_session: Session,
) -> None:
    applicant = _make_user(
        db_session, name="Applicant", email="app@example.com", role="USER"
    )
    app_row = OrganizerApplication(
        user_id=applicant.id,
        organization_name="City Jazz Collective",
        event_type="Music",
        experience_description="Organized 12 local jazz concerts.",
    )
    db_session.add(app_row)
    db_session.commit()
    db_session.refresh(app_row)

    assert app_row.status == "PENDING"
    assert app_row.reviewed_at is None
    assert app_row.reviewed_by is None
    assert app_row.applicant.id == applicant.id

    invalid_app = OrganizerApplication(
        user_id=applicant.id,
        organization_name="Bad Org",
        event_type="Tech",
        experience_description="Test",
        status="INVALID_STATUS",
    )
    db_session.add(invalid_app)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_require_event_manager_and_ownership_helpers(db_session: Session) -> None:
    admin = _make_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    org1 = _make_user(
        db_session, name="Org One", email="org1@example.com", role="ORGANIZER"
    )
    org2 = _make_user(
        db_session, name="Org Two", email="org2@example.com", role="ORGANIZER"
    )
    customer = _make_user(
        db_session, name="Customer", email="cust@example.com", role="USER"
    )

    assert require_event_manager(admin).id == admin.id
    assert require_event_manager(org1).id == org1.id
    with pytest.raises(HTTPException) as exc_user:
        require_event_manager(customer)
    assert exc_user.value.status_code == 403

    event = Event(
        event_code="EVT-OWN-1",
        name="Org1 Event",
        venue="Hall",
        category="Music",
        event_datetime=datetime.now(timezone.utc) + timedelta(days=5),
        ticket_price=Decimal("25.00"),
        available_seats=30,
        created_by=org1.id,
    )
    db_session.add(event)
    db_session.commit()
    db_session.refresh(event)

    # Admin and owner allowed
    ensure_event_owner_or_admin(event, admin)
    ensure_event_owner_or_admin(event, org1)

    # Another organizer and regular user denied
    with pytest.raises(HTTPException) as exc_other_org:
        ensure_event_owner_or_admin(event, org2)
    assert exc_other_org.value.status_code == 403

    with pytest.raises(HTTPException) as exc_customer:
        ensure_event_owner_or_admin(event, customer)
    assert exc_customer.value.status_code == 403


def test_migration_script_validates_single_admin_and_is_idempotent() -> None:
    # 0 admins -> abort
    engine_zero = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    with engine_zero.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT, password_hash TEXT, role TEXT, created_at TEXT)"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE events (id INTEGER PRIMARY KEY, event_code TEXT, name TEXT, venue TEXT, category TEXT, event_datetime TEXT, ticket_price NUMERIC, available_seats INTEGER, created_at TEXT)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO users VALUES (1, 'User', 'u@e.com', 'h', 'USER', '2026-01-01')"
            )
        )

    with pytest.raises(RuntimeError, match="zero ADMIN"):
        migrate_roles_and_ownership(engine_zero)
    engine_zero.dispose()

    # >1 admins -> abort
    engine_two = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    with engine_two.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT, password_hash TEXT, role TEXT, created_at TEXT)"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE events (id INTEGER PRIMARY KEY, event_code TEXT, name TEXT, venue TEXT, category TEXT, event_datetime TEXT, ticket_price NUMERIC, available_seats INTEGER, created_at TEXT)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO users VALUES (1, 'Admin1', 'a1@e.com', 'h', 'ADMIN', '2026-01-01'), (2, 'Admin2', 'a2@e.com', 'h', 'ADMIN', '2026-01-01')"
            )
        )

    with pytest.raises(RuntimeError, match="expected exactly 1 ADMIN"):
        migrate_roles_and_ownership(engine_two)
    engine_two.dispose()

    # Exactly 1 admin -> backfill & create organizer_applications, idempotent on re-run
    engine_one = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    with engine_one.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT, password_hash TEXT, role TEXT, created_at TEXT)"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE events (id INTEGER PRIMARY KEY, event_code TEXT, name TEXT, venue TEXT, category TEXT, event_datetime TEXT, ticket_price NUMERIC, available_seats INTEGER, created_at TEXT)"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE bookings (id INTEGER PRIMARY KEY, user_id INTEGER, event_id INTEGER, tickets INTEGER, total_price NUMERIC, booked_at TEXT, status TEXT)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO users VALUES (10, 'Admin', 'a@e.com', 'h', 'ADMIN', '2026-01-01'), (11, 'User', 'u@e.com', 'h', 'USER', '2026-01-01')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO events VALUES (1, 'E1', 'Event 1', 'Hall', 'Music', '2026-12-30', 50, 100, '2026-01-01')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO bookings VALUES (1, 11, 1, 2, 100, '2026-01-02', 'CONFIRMED')"
            )
        )

    first = migrate_roles_and_ownership(engine_one)
    assert first["initial_admin_id"] == 10
    assert first["backfilled_events"] == 1
    assert first["total_events"] == 1
    assert first["total_bookings"] == 1
    assert first["total_users"] == 2
    assert first["organizer_applications_ready"] is True

    # Re-run safely (idempotent)
    second = migrate_roles_and_ownership(engine_one)
    assert second["backfilled_events"] == 0
    assert second["total_events"] == 1
    assert second["total_bookings"] == 1

    insp = inspect(engine_one)
    assert "organizer_applications" in insp.get_table_names()
    event_cols = {c["name"] for c in insp.get_columns("events")}
    assert "created_by" in event_cols
    with engine_one.connect() as conn:
        owner_id = conn.execute(
            text("SELECT created_by FROM events WHERE id = 1")
        ).scalar_one()
        assert owner_id == 10
    engine_one.dispose()
