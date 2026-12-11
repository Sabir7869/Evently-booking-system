import pytest
from fastapi.testclient import TestClient

from app.main import app, parse_cors_origins

client = TestClient(app)


def test_health_check() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_cors_allows_configured_origin_and_blocks_unlisted_origin() -> None:
    allowed = client.get(
        "/health",
        headers={"Origin": "http://localhost:5173"},
    )
    assert allowed.status_code == 200
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"

    disallowed = client.get(
        "/health",
        headers={"Origin": "https://untrusted.example.com"},
    )
    assert disallowed.status_code == 200
    assert "access-control-allow-origin" not in disallowed.headers


def test_parse_cors_origins_rejects_wildcard() -> None:
    assert parse_cors_origins("http://localhost:5173, http://127.0.0.1:5173 ") == [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    with pytest.raises(ValueError, match="Wildcard"):
        parse_cors_origins("*")
