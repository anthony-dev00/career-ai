"""
Integration test exercising the JWKS auth dependency through a FastAPI
TestClient — proves the request -> dep -> _verify_token wiring works for
both header and cookie token transport modes.

This is the lighter alternative to a full cross-service E2E (apps/web ->
apps/service) — it sidesteps the apps/service startup event (which requires
a real Postgres connection) by mounting only the JWKS auth dep on a
purpose-built test app. The full pipeline exercised:

    HTTP request (header or cookie) ->
    FastAPI dependency injection ->
    _get_current_user_id ->
    _verify_token ->
    JWKS fetch (mocked) -> RS256 verification -> user_id claim

Anything past that point (DB lookup, org context) is covered by
test_jwks_auth.py unit tests.
"""

import asyncio
import time

import jwt
import pytest
from fastapi import FastAPI, Depends
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, MagicMock
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives import serialization


# Standalone keypair for this integration suite — independent of test_jwks_auth.py
_private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_public_numbers = _private_key.public_key().public_numbers()
_private_pem = _private_key.private_bytes(
    encoding=serialization.Encoding.PEM,
    format=serialization.PrivateFormat.PKCS8,
    encryption_algorithm=serialization.NoEncryption(),
)


def _b64url(n: int, length: int) -> str:
    import base64
    return base64.urlsafe_b64encode(n.to_bytes(length, "big")).rstrip(b"=").decode()


def _make_jwks_response():
    return {
        "keys": [
            {
                "kty": "RSA",
                "kid": "integ-test-kid",
                "use": "sig",
                "alg": "RS256",
                "n": _b64url(_public_numbers.n, 256),
                "e": _b64url(_public_numbers.e, 3),
            }
        ]
    }


def _sign(sub: str = "user_integ_1") -> str:
    now = int(time.time())
    return jwt.encode(
        {
            "sub": sub,
            "iss": "http://localhost:4000",
            "aud": "thorneai",
            "iat": now,
            "exp": now + 1800,
        },
        _private_pem,
        algorithm="RS256",
        headers={"kid": "integ-test-kid"},
    )


@pytest.fixture(autouse=True)
def setup_jwks_env(monkeypatch):
    """Mock JWKS HTTP fetch and AUTH_JWKS_URL env."""
    monkeypatch.setenv("AUTH_JWKS_URL", "http://localhost:4000/.well-known/jwks.json")
    monkeypatch.setenv("AUTH_APP_URL", "http://localhost:4000")

    mock_response = MagicMock()
    mock_response.json.return_value = _make_jwks_response()
    mock_response.raise_for_status = MagicMock()

    mock_client = AsyncMock()
    mock_client.get.return_value = mock_response
    mock_client.aclose = AsyncMock()

    monkeypatch.setattr("middleware.jwks_auth._get_http_client", lambda: mock_client)

    # Reset cache (matches test_jwks_auth.py pattern)
    from middleware.jwks_auth import _reset_cache
    asyncio.get_event_loop().run_until_complete(_reset_cache())


@pytest.fixture
def client():
    """Build a minimal FastAPI app that mounts only the JWKS auth dep.

    Critically, we do NOT import apps/service/app/main.py — its startup
    event opens a real Postgres connection, which is not available in CI.
    """
    from middleware.jwks_auth import _get_current_user_id

    app = FastAPI()

    @app.get("/whoami")
    async def whoami(user_id: str = Depends(_get_current_user_id)):
        return {"user_id": user_id}

    return TestClient(app)


def test_authorization_header_flow_returns_user_id(client):
    """Request with Authorization: Bearer <token> reaches the dep and returns sub."""
    token = _sign("user_via_header")
    resp = client.get("/whoami", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    assert resp.json() == {"user_id": "user_via_header"}


def test_cookie_flow_returns_user_id(client):
    """Request with access_token cookie (no header) reaches the dep and returns sub."""
    token = _sign("user_via_cookie")
    resp = client.get("/whoami", cookies={"access_token": token})
    assert resp.status_code == 200
    assert resp.json() == {"user_id": "user_via_cookie"}


def test_no_credentials_returns_401(client):
    """Request with neither header nor cookie is rejected with 401."""
    resp = client.get("/whoami")
    assert resp.status_code == 401
    body = resp.json()
    # FastAPI HTTPException renders as {"detail": "..."}.
    assert "detail" in body
    assert "not authenticated" in body["detail"].lower()


def test_invalid_token_returns_401(client):
    """A garbage token is rejected with 401, not 500."""
    resp = client.get("/whoami", headers={"Authorization": "Bearer not-a-jwt"})
    assert resp.status_code == 401


def test_hs256_token_returns_401(client):
    """An HS256 token (legacy auth system) is rejected at the dep with 401."""
    now = int(time.time())
    bad_token = jwt.encode(
        {
            "sub": "user_legacy",
            "iss": "http://localhost:4000",
            "aud": "thorneai",
            "iat": now,
            "exp": now + 1800,
        },
        "shared-secret",
        algorithm="HS256",
    )
    resp = client.get("/whoami", headers={"Authorization": f"Bearer {bad_token}"})
    assert resp.status_code == 401


def test_expired_token_beyond_leeway_returns_401(client):
    """Token expired well beyond 30s leeway returns 401."""
    now = int(time.time())
    expired = jwt.encode(
        {
            "sub": "user_x",
            "iss": "http://localhost:4000",
            "aud": "thorneai",
            "iat": now - 7200,
            "exp": now - 3600,  # 1h past
        },
        _private_pem,
        algorithm="RS256",
        headers={"kid": "integ-test-kid"},
    )
    resp = client.get("/whoami", headers={"Authorization": f"Bearer {expired}"})
    assert resp.status_code == 401
