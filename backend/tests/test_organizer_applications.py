from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.security import (
    create_access_token,
    ensure_event_owner_or_admin,
    hash_password,
    require_event_manager,
)
from app.models.booking import Booking
from app.models.event import Event
from app.models.organizer_application import OrganizerApplication
from app.models.user import User


def _create_user(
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


def _application_payload(**overrides) -> dict:
    payload = {
        "organization_name": "Metro Live Collective",
        "event_type": "Music",
        "experience_description": "Produced 15 independent concerts across local venues.",
    }
    payload.update(overrides)
    return payload


# ---------------------------------------------------------------------------
# Application submission
# ---------------------------------------------------------------------------


def test_user_can_submit_organizer_application(
    client: TestClient,
    db_session: Session,
) -> None:
    user, headers = _create_user(
        db_session, name="Alice User", email="alice@example.com", role="USER"
    )
    # Client attempts to spoof user_id and status; backend must ignore them.
    response = client.post(
        "/api/organizer-applications",
        json=_application_payload(user_id=9999, status="APPROVED"),
        headers=headers,
    )
    assert response.status_code == 201
    data = response.json()
    assert data["user_id"] == user.id
    assert data["organization_name"] == "Metro Live Collective"
    assert data["event_type"] == "Music"
    assert data["status"] == "PENDING"
    assert data["reviewed_at"] is None
    assert data["reviewed_by"] is None


def test_user_cannot_submit_duplicate_pending_application(
    client: TestClient,
    db_session: Session,
) -> None:
    _, headers = _create_user(
        db_session, name="Alice User", email="alice@example.com", role="USER"
    )
    first = client.post(
        "/api/organizer-applications", json=_application_payload(), headers=headers
    )
    assert first.status_code == 201

    second = client.post(
        "/api/organizer-applications",
        json=_application_payload(organization_name="Second Org"),
        headers=headers,
    )
    assert second.status_code == 409


def test_user_can_reapply_after_rejection(
    client: TestClient,
    db_session: Session,
) -> None:
    _, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    _, user_headers = _create_user(
        db_session, name="Alice", email="alice@example.com", role="USER"
    )

    first = client.post(
        "/api/organizer-applications", json=_application_payload(), headers=user_headers
    )
    assert first.status_code == 201
    first_id = first.json()["id"]

    rejected = client.post(
        f"/api/admin/organizer-applications/{first_id}/reject",
        headers=admin_headers,
    )
    assert rejected.status_code == 200

    reapplied = client.post(
        "/api/organizer-applications",
        json=_application_payload(organization_name="Updated Collective"),
        headers=user_headers,
    )
    assert reapplied.status_code == 201
    assert reapplied.json()["status"] == "PENDING"


def test_organizer_and_admin_cannot_submit_application(
    client: TestClient,
    db_session: Session,
) -> None:
    _, org_headers = _create_user(
        db_session, name="Org", email="org@example.com", role="ORGANIZER"
    )
    _, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )

    org_res = client.post(
        "/api/organizer-applications",
        json=_application_payload(),
        headers=org_headers,
    )
    assert org_res.status_code == 403

    admin_res = client.post(
        "/api/organizer-applications",
        json=_application_payload(),
        headers=admin_headers,
    )
    assert admin_res.status_code == 403


def test_unauthenticated_application_submission_rejected(
    client: TestClient,
) -> None:
    res = client.post("/api/organizer-applications", json=_application_payload())
    assert res.status_code == 401


def test_blank_application_fields_return_422(
    client: TestClient,
    db_session: Session,
) -> None:
    _, headers = _create_user(
        db_session, name="Alice", email="alice@example.com", role="USER"
    )
    res = client.post(
        "/api/organizer-applications",
        json=_application_payload(organization_name="   "),
        headers=headers,
    )
    assert res.status_code == 422


# ---------------------------------------------------------------------------
# Application visibility & filtering
# ---------------------------------------------------------------------------


def test_my_applications_scoped_to_current_user(
    client: TestClient,
    db_session: Session,
) -> None:
    _, alice_headers = _create_user(
        db_session, name="Alice", email="alice@example.com", role="USER"
    )
    _, bob_headers = _create_user(
        db_session, name="Bob", email="bob@example.com", role="USER"
    )

    a_res = client.post(
        "/api/organizer-applications",
        json=_application_payload(organization_name="Alice Org"),
        headers=alice_headers,
    )
    b_res = client.post(
        "/api/organizer-applications",
        json=_application_payload(organization_name="Bob Org"),
        headers=bob_headers,
    )
    assert a_res.status_code == 201
    assert b_res.status_code == 201

    alice_mine = client.get("/api/organizer-applications/my", headers=alice_headers)
    assert alice_mine.status_code == 200
    alice_list = alice_mine.json()
    assert len(alice_list) == 1
    assert alice_list[0]["organization_name"] == "Alice Org"


def test_admin_application_listing_permissions_and_status_filter(
    client: TestClient,
    db_session: Session,
) -> None:
    _, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    _, org_headers = _create_user(
        db_session, name="Org", email="org@example.com", role="ORGANIZER"
    )
    _, alice_headers = _create_user(
        db_session, name="Alice", email="alice@example.com", role="USER"
    )
    _, bob_headers = _create_user(
        db_session, name="Bob", email="bob@example.com", role="USER"
    )

    # Unauthenticated -> 401; USER and ORGANIZER -> 403
    assert client.get("/api/admin/organizer-applications").status_code == 401
    assert (
        client.get(
            "/api/admin/organizer-applications", headers=alice_headers
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/admin/organizer-applications", headers=org_headers
        ).status_code
        == 403
    )

    app1 = client.post(
        "/api/organizer-applications",
        json=_application_payload(organization_name="Alice Org"),
        headers=alice_headers,
    ).json()
    app2 = client.post(
        "/api/organizer-applications",
        json=_application_payload(organization_name="Bob Org"),
        headers=bob_headers,
    ).json()

    approve_res = client.post(
        f"/api/admin/organizer-applications/{app1['id']}/approve",
        headers=admin_headers,
    )
    assert approve_res.status_code == 200

    all_res = client.get("/api/admin/organizer-applications", headers=admin_headers)
    assert all_res.status_code == 200
    assert len(all_res.json()) == 2

    pending_res = client.get(
        "/api/admin/organizer-applications",
        params={"status": "PENDING"},
        headers=admin_headers,
    )
    assert pending_res.status_code == 200
    pending = pending_res.json()
    assert len(pending) == 1
    assert pending[0]["id"] == app2["id"]
    assert pending[0]["applicant_name"] == "Bob"
    assert pending[0]["applicant_email"] == "bob@example.com"

    approved_res = client.get(
        "/api/admin/organizer-applications",
        params={"status": "APPROVED"},
        headers=admin_headers,
    )
    assert approved_res.status_code == 200
    assert [a["id"] for a in approved_res.json()] == [app1["id"]]

    invalid_status = client.get(
        "/api/admin/organizer-applications",
        params={"status": "UNKNOWN"},
        headers=admin_headers,
    )
    assert invalid_status.status_code == 422


# ---------------------------------------------------------------------------
# Approval & Rejection
# ---------------------------------------------------------------------------


def test_admin_approve_promotes_user_and_prevents_double_review(
    client: TestClient,
    db_session: Session,
) -> None:
    admin, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    applicant, applicant_headers = _create_user(
        db_session, name="Alice", email="alice@example.com", role="USER"
    )
    _, org_headers = _create_user(
        db_session, name="Existing Org", email="org@example.com", role="ORGANIZER"
    )

    created = client.post(
        "/api/organizer-applications",
        json=_application_payload(),
        headers=applicant_headers,
    ).json()
    app_id = created["id"]

    # Non-admin cannot approve
    assert (
        client.post(
            f"/api/admin/organizer-applications/{app_id}/approve",
            headers=applicant_headers,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/admin/organizer-applications/{app_id}/approve",
            headers=org_headers,
        ).status_code
        == 403
    )

    # Missing application -> 404
    assert (
        client.post(
            "/api/admin/organizer-applications/99999/approve",
            headers=admin_headers,
        ).status_code
        == 404
    )

    # Admin approves
    approved = client.post(
        f"/api/admin/organizer-applications/{app_id}/approve",
        headers=admin_headers,
    )
    assert approved.status_code == 200
    body = approved.json()
    assert body["status"] == "APPROVED"
    assert body["reviewed_by"] == admin.id
    assert body["reviewed_at"] is not None
    assert body["applicant_name"] == "Alice"
    assert body["applicant_email"] == "alice@example.com"

    db_session.refresh(applicant)
    assert applicant.role == "ORGANIZER"
    db_session.refresh(admin)
    assert admin.role == "ADMIN"

    # Double approval or post-approval rejection returns 409
    assert (
        client.post(
            f"/api/admin/organizer-applications/{app_id}/approve",
            headers=admin_headers,
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/api/admin/organizer-applications/{app_id}/reject",
            headers=admin_headers,
        ).status_code
        == 409
    )


def test_admin_reject_keeps_user_role_and_prevents_double_review(
    client: TestClient,
    db_session: Session,
) -> None:
    admin, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    applicant, applicant_headers = _create_user(
        db_session, name="Alice", email="alice@example.com", role="USER"
    )

    created = client.post(
        "/api/organizer-applications",
        json=_application_payload(),
        headers=applicant_headers,
    ).json()
    app_id = created["id"]

    # Non-admin cannot reject
    assert (
        client.post(
            f"/api/admin/organizer-applications/{app_id}/reject",
            headers=applicant_headers,
        ).status_code
        == 403
    )

    rejected = client.post(
        f"/api/admin/organizer-applications/{app_id}/reject",
        headers=admin_headers,
    )
    assert rejected.status_code == 200
    body = rejected.json()
    assert body["status"] == "REJECTED"
    assert body["reviewed_by"] == admin.id
    assert body["reviewed_at"] is not None

    db_session.refresh(applicant)
    assert applicant.role == "USER"

    # Already rejected cannot be rejected or approved again
    assert (
        client.post(
            f"/api/admin/organizer-applications/{app_id}/reject",
            headers=admin_headers,
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/api/admin/organizer-applications/{app_id}/approve",
            headers=admin_headers,
        ).status_code
        == 409
    )


# ---------------------------------------------------------------------------
# Organizer management & revocation
# ---------------------------------------------------------------------------


def test_admin_list_organizers_and_revoke_preserves_events_and_bookings(
    client: TestClient,
    db_session: Session,
) -> None:
    admin, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    applicant, applicant_headers = _create_user(
        db_session, name="Alice Org", email="alice@example.com", role="USER"
    )
    customer, _ = _create_user(
        db_session, name="Bob Buyer", email="bob@example.com", role="USER"
    )

    # Apply and approve Alice as ORGANIZER
    app_row = client.post(
        "/api/organizer-applications",
        json=_application_payload(organization_name="Alice Productions"),
        headers=applicant_headers,
    ).json()
    assert (
        client.post(
            f"/api/admin/organizer-applications/{app_row['id']}/approve",
            headers=admin_headers,
        ).status_code
        == 200
    )

    # Non-admin cannot list or revoke organizers
    assert (
        client.get("/api/admin/organizers", headers=applicant_headers).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/admin/organizers/{applicant.id}/revoke",
            headers=applicant_headers,
        ).status_code
        == 403
    )

    # Admin lists organizers without exposing password_hash
    list_res = client.get("/api/admin/organizers", headers=admin_headers)
    assert list_res.status_code == 200
    organizers = list_res.json()
    assert len(organizers) == 1
    assert organizers[0]["id"] == applicant.id
    assert organizers[0]["name"] == "Alice Org"
    assert organizers[0]["email"] == "alice@example.com"
    assert organizers[0]["organization_name"] == "Alice Productions"
    assert "password_hash" not in organizers[0]

    # Seed an event created by Alice and a booking by Bob
    event = Event(
        event_code="EVT-ORG-KEEP",
        name="Alice Show",
        venue="Main Hall",
        category="Music",
        event_datetime=datetime.now(timezone.utc) + timedelta(days=5),
        ticket_price=Decimal("40.00"),
        available_seats=20,
        created_by=applicant.id,
    )
    db_session.add(event)
    db_session.commit()
    db_session.refresh(event)

    booking = Booking(
        user_id=customer.id,
        event_id=event.id,
        tickets=2,
        total_price=Decimal("80.00"),
        status="CONFIRMED",
    )
    db_session.add(booking)
    db_session.commit()
    db_session.refresh(booking)

    # Missing user -> 404
    assert (
        client.post(
            "/api/admin/organizers/99999/revoke", headers=admin_headers
        ).status_code
        == 404
    )

    # Revoking a normal USER or ADMIN -> 409
    assert (
        client.post(
            f"/api/admin/organizers/{customer.id}/revoke", headers=admin_headers
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/api/admin/organizers/{admin.id}/revoke", headers=admin_headers
        ).status_code
        == 409
    )

    # Revoke Alice's organizer privileges
    revoked = client.post(
        f"/api/admin/organizers/{applicant.id}/revoke", headers=admin_headers
    )
    assert revoked.status_code == 200
    assert revoked.json()["role"] == "USER"

    db_session.refresh(applicant)
    assert applicant.role == "USER"

    # Existing event and booking must remain intact
    stored_event = db_session.execute(
        select(Event).where(Event.id == event.id)
    ).scalar_one_or_none()
    stored_booking = db_session.execute(
        select(Booking).where(Booking.id == booking.id)
    ).scalar_one_or_none()
    assert stored_event is not None
    assert stored_event.created_by == applicant.id
    assert stored_booking is not None
    assert stored_booking.status == "CONFIRMED"

    # Revoked organizer no longer appears in /api/admin/organizers
    after_list = client.get("/api/admin/organizers", headers=admin_headers)
    assert after_list.status_code == 200
    assert after_list.json() == []


# ---------------------------------------------------------------------------
# Phase 2.1 regression tests
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("event_type", ""),
        ("event_type", "   "),
        ("experience_description", ""),
        ("experience_description", "   \t\n "),
    ],
)
def test_empty_and_whitespace_event_type_and_experience_return_422(
    client: TestClient,
    db_session: Session,
    field: str,
    value: str,
) -> None:
    _, headers = _create_user(
        db_session, name="Alice", email="alice@example.com", role="USER"
    )
    res = client.post(
        "/api/organizer-applications",
        json=_application_payload(**{field: value}),
        headers=headers,
    )
    assert res.status_code == 422


def test_spoofed_reviewed_by_and_role_cannot_modify_identity_or_permissions(
    client: TestClient,
    db_session: Session,
) -> None:
    user, headers = _create_user(
        db_session, name="Alice", email="alice@example.com", role="USER"
    )
    res = client.post(
        "/api/organizer-applications",
        json=_application_payload(
            user_id=99999,
            reviewed_by=1,
            role="ADMIN",
            status="APPROVED",
        ),
        headers=headers,
    )
    assert res.status_code == 201
    body = res.json()
    assert body["user_id"] == user.id
    assert body["reviewed_by"] is None
    assert body["status"] == "PENDING"

    db_session.refresh(user)
    assert user.role == "USER"
    assert (
        client.get("/api/admin/organizer-applications", headers=headers).status_code
        == 403
    )


def test_organizer_cannot_reject_list_or_revoke_and_missing_reject_returns_404(
    client: TestClient,
    db_session: Session,
) -> None:
    _, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    _, org_headers = _create_user(
        db_session, name="Org", email="org@example.com", role="ORGANIZER"
    )
    applicant, applicant_headers = _create_user(
        db_session, name="Alice", email="alice@example.com", role="USER"
    )

    created = client.post(
        "/api/organizer-applications",
        json=_application_payload(),
        headers=applicant_headers,
    ).json()
    app_id = created["id"]

    # ORGANIZER cannot reject an application, list organizers, or revoke privileges
    assert (
        client.post(
            f"/api/admin/organizer-applications/{app_id}/reject",
            headers=org_headers,
        ).status_code
        == 403
    )
    assert (
        client.get("/api/admin/organizers", headers=org_headers).status_code == 403
    )
    assert (
        client.post(
            f"/api/admin/organizers/{applicant.id}/revoke",
            headers=org_headers,
        ).status_code
        == 403
    )

    # Missing application on reject returns 404 for ADMIN
    assert (
        client.post(
            "/api/admin/organizer-applications/99999/reject",
            headers=admin_headers,
        ).status_code
        == 404
    )


def test_revocation_preserves_application_history_and_blocks_organizer_access(
    client: TestClient,
    db_session: Session,
) -> None:
    admin, admin_headers = _create_user(
        db_session, name="Admin", email="admin@example.com", role="ADMIN"
    )
    applicant, applicant_headers = _create_user(
        db_session, name="Alice", email="alice@example.com", role="USER"
    )

    created = client.post(
        "/api/organizer-applications",
        json=_application_payload(organization_name="Alice Live"),
        headers=applicant_headers,
    ).json()
    app_id = created["id"]

    assert (
        client.post(
            f"/api/admin/organizer-applications/{app_id}/approve",
            headers=admin_headers,
        ).status_code
        == 200
    )

    # Create an event owned by Alice while she is an ORGANIZER
    event = Event(
        event_code="EVT-REVOKED-ORG",
        name="Alice Event",
        venue="Hall B",
        category="Music",
        event_datetime=datetime.now(timezone.utc) + timedelta(days=3),
        ticket_price=Decimal("25.00"),
        available_seats=30,
        created_by=applicant.id,
    )
    db_session.add(event)
    db_session.commit()
    db_session.refresh(event)

    # Revoke organizer privileges
    revoke_res = client.post(
        f"/api/admin/organizers/{applicant.id}/revoke",
        headers=admin_headers,
    )
    assert revoke_res.status_code == 200

    # Application history remains intact in DB and via /my
    stored_app = db_session.scalar(
        select(OrganizerApplication).where(OrganizerApplication.id == app_id)
    )
    assert stored_app is not None
    assert stored_app.status == "APPROVED"
    assert stored_app.reviewed_by == admin.id
    assert stored_app.reviewed_at is not None

    my_res = client.get("/api/organizer-applications/my", headers=applicant_headers)
    assert my_res.status_code == 200
    assert len(my_res.json()) == 1
    assert my_res.json()[0]["id"] == app_id
    assert my_res.json()[0]["status"] == "APPROVED"

    # Immediately reflected on /api/auth/me and organizer-only security helpers
    me_res = client.get("/api/auth/me", headers=applicant_headers)
    assert me_res.status_code == 200
    assert me_res.json()["role"] == "USER"

    db_session.refresh(applicant)
    with pytest.raises(HTTPException) as manager_exc:
        require_event_manager(applicant)
    assert manager_exc.value.status_code == 403

    with pytest.raises(HTTPException) as owner_exc:
        ensure_event_owner_or_admin(event, applicant)
    assert owner_exc.value.status_code == 403


def test_submit_refreshes_stale_identity_map_user_role(
    client: TestClient,
    db_session: Session,
) -> None:
    user, headers = _create_user(
        db_session, name="Alice", email="alice@example.com", role="USER"
    )
    # Commit an out-of-band role promotion via raw SQL while keeping the existing
    # identity-map instance un-expired as 'USER', simulating a concurrent promotion
    # committed after get_current_user loaded the cached User object.
    db_session.expire_on_commit = False
    try:
        db_session.execute(
            text("UPDATE users SET role = 'ORGANIZER' WHERE id = :user_id"),
            {"user_id": user.id},
        )
        db_session.commit()
    finally:
        db_session.expire_on_commit = True

    assert user.role == "USER"

    res = client.post(
        "/api/organizer-applications",
        json=_application_payload(),
        headers=headers,
    )
    assert res.status_code == 403
    assert user.role == "ORGANIZER"
