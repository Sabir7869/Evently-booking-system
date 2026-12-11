from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import (
    AuthSettings,
    create_access_token,
    get_auth_settings,
)
from app.models.user import User


def _register_user(
    client: TestClient,
    *,
    name: str = "Alice Example",
    email: str = "alice@example.com",
    password: str = "strongpassword123",
    extra: dict | None = None,
):
    payload = {"name": name, "email": email, "password": password}
    if extra:
        payload.update(extra)
    return client.post("/api/auth/register", json=payload)


def test_register_success(client: TestClient) -> None:
    response = _register_user(client)
    assert response.status_code == 201
    data = response.json()
    assert data["name"] == "Alice Example"
    assert data["email"] == "alice@example.com"
    assert data["role"] == "USER"
    assert "id" in data
    assert "created_at" in data
    assert "password" not in data
    assert "password_hash" not in data


def test_register_blank_name_rejected(client: TestClient) -> None:
    response = _register_user(client, name="   ")
    assert response.status_code == 422


def test_register_duplicate_email_returns_409(client: TestClient) -> None:
    first = _register_user(client)
    assert first.status_code == 201

    second = _register_user(client, name="Alice Clone")
    assert second.status_code == 409


def test_register_stores_password_as_hash(
    client: TestClient,
    db_session: Session,
) -> None:
    raw_password = "supersecretpassword"
    response = _register_user(client, password=raw_password)
    assert response.status_code == 201

    user = db_session.query(User).filter(User.email == "alice@example.com").first()
    assert user is not None
    assert user.password_hash != raw_password
    assert user.password_hash.startswith("$argon2")


def test_register_cannot_assign_admin(
    client: TestClient,
    db_session: Session,
) -> None:
    response = _register_user(
        client,
        email="escalate@example.com",
        extra={"role": "ADMIN"},
    )
    assert response.status_code == 201
    assert response.json()["role"] == "USER"

    user = db_session.query(User).filter(User.email == "escalate@example.com").first()
    assert user is not None
    assert user.role == "USER"


def test_login_success(client: TestClient) -> None:
    reg = _register_user(client)
    assert reg.status_code == 201

    login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "strongpassword123"},
    )
    assert login.status_code == 200
    body = login.json()
    assert "access_token" in body
    assert body["token_type"] == "bearer"


def test_login_incorrect_password(client: TestClient) -> None:
    reg = _register_user(client)
    assert reg.status_code == 201

    login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "wrongpassword"},
    )
    assert login.status_code == 401


def test_login_unknown_email(client: TestClient) -> None:
    login = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "strongpassword123"},
    )
    assert login.status_code == 401


def test_me_missing_or_invalid_jwt(client: TestClient) -> None:
    missing = client.get("/api/auth/me")
    assert missing.status_code == 401

    invalid = client.get(
        "/api/auth/me",
        headers={"Authorization": "Bearer not-a-valid-jwt"},
    )
    assert invalid.status_code == 401

    expired_token = create_access_token(
        subject="1",
        expires_delta=timedelta(minutes=-5),
    )
    expired = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert expired.status_code == 401


def test_me_success(client: TestClient) -> None:
    reg = _register_user(client)
    assert reg.status_code == 201
    user_id = reg.json()["id"]

    login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "strongpassword123"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]

    me = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me.status_code == 200
    data = me.json()
    assert data["id"] == user_id
    assert data["name"] == "Alice Example"
    assert data["email"] == "alice@example.com"
    assert data["role"] == "USER"
    assert "password_hash" not in data


def test_invalid_jwt_secret_fails_without_exposing_secret(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    bad_secret = "too-short-secret"
    monkeypatch.setenv("JWT_SECRET_KEY", bad_secret)
    monkeypatch.setattr(
        AuthSettings,
        "model_config",
        {**AuthSettings.model_config, "env_file": None},
    )
    get_auth_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError) as exc_info:
            get_auth_settings()
        assert "Invalid JWT configuration" in str(exc_info.value)
        assert bad_secret not in str(exc_info.value)
    finally:
        monkeypatch.undo()
        get_auth_settings.cache_clear()
