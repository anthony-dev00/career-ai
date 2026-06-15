"""
Tests for JWKS-based JWT validation middleware.
"""

import time
import pytest
import jwt
from unittest.mock import AsyncMock, MagicMock, patch
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives import serialization

# Generate test RSA keypair
_private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_public_key = _private_key.public_key()

_private_pem = _private_key.private_bytes(
    encoding=serialization.Encoding.PEM,
    format=serialization.PrivateFormat.PKCS8,
    encryption_algorithm=serialization.NoEncryption(),
)

_public_pem = _public_key.public_bytes(
    encoding=serialization.Encoding.PEM,
    format=serialization.PublicFormat.SubjectPublicKeyInfo,
)

_public_numbers = _public_key.public_numbers()


def _make_jwks_response():
    """Build a JWKS JSON response with our test public key."""
    import base64

    def _b64url(n: int, length: int) -> str:
        return base64.urlsafe_b64encode(n.to_bytes(length, "big")).rstrip(b"=").decode()

    return {
        "keys": [
            {
                "kty": "RSA",
                "kid": "test-kid",
                "use": "sig",
                "alg": "RS256",
                "n": _b64url(_public_numbers.n, 256),
                "e": _b64url(_public_numbers.e, 3),
            }
        ]
    }


def _sign_token(payload: dict, expired: bool = False) -> str:
    """Sign a test JWT with our RSA private key."""
    now = int(time.time())
    claims = {
        "sub": payload.get("sub", "user_1"),
        "email": payload.get("email", "test@example.com"),
        "name": payload.get("name", "Test"),
        "organizationId": payload.get("organizationId", "org_1"),
        "organizationRole": payload.get("organizationRole", "STUDENT"),
        "iss": "http://localhost:4000",
        # Service requires aud="thorneai" — see middleware/jwks_auth.py
        "aud": payload.get("aud", "thorneai"),
        "iat": now,
        "exp": now - 120 if expired else now + 1800,
    }
    return jwt.encode(claims, _private_pem, algorithm="RS256", headers={"kid": "test-kid"})


@pytest.fixture(autouse=True)
def mock_env(monkeypatch):
    monkeypatch.setenv("AUTH_JWKS_URL", "http://localhost:4000/.well-known/jwks.json")
    monkeypatch.delenv("THORNEAI_SECRET", raising=False)


@pytest.fixture(autouse=True)
def mock_jwks_fetch(monkeypatch):
    """Mock httpx.AsyncClient to return our test JWKS."""
    mock_response = MagicMock()
    mock_response.json.return_value = _make_jwks_response()
    mock_response.raise_for_status = MagicMock()

    mock_client = AsyncMock()
    mock_client.get.return_value = mock_response
    mock_client.aclose = AsyncMock()

    monkeypatch.setattr("middleware.jwks_auth._get_http_client", lambda: mock_client)

    # Reset cache before each test
    import asyncio
    from middleware.jwks_auth import _reset_cache
    asyncio.get_event_loop().run_until_complete(_reset_cache())


class TestVerifyToken:
    @pytest.mark.asyncio
    async def test_valid_rs256_token(self):
        from middleware.jwks_auth import _verify_token
        token = _sign_token({"sub": "user_1"})
        user_id = await _verify_token(token)
        assert user_id == "user_1"

    @pytest.mark.asyncio
    async def test_expired_token_raises(self):
        from middleware.jwks_auth import _verify_token
        token = _sign_token({"sub": "user_1"}, expired=True)
        with pytest.raises(Exception):
            await _verify_token(token)

    @pytest.mark.asyncio
    async def test_hs256_token_rejected(self):
        """Old HS256 tokens from the previous auth system must be rejected."""
        from middleware.jwks_auth import _verify_token
        token = jwt.encode(
            {"sub": "user_1", "exp": int(time.time()) + 1800},
            "old-shared-secret",
            algorithm="HS256",
        )
        with pytest.raises(Exception):
            await _verify_token(token)

    @pytest.mark.asyncio
    async def test_tampered_token_rejected(self):
        from middleware.jwks_auth import _verify_token
        token = _sign_token({"sub": "user_1"})
        # Tamper with the token
        parts = token.split(".")
        parts[1] = parts[1][::-1]
        tampered = ".".join(parts)
        with pytest.raises(Exception):
            await _verify_token(tampered)

    @pytest.mark.asyncio
    async def test_missing_sub_rejected(self):
        from middleware.jwks_auth import _verify_token
        now = int(time.time())
        token = jwt.encode(
            {
                "email": "no-sub@example.com",
                "iss": "http://localhost:4000",
                # aud is required by the verifier — include so the failure
                # mode under test is the missing sub, not the missing aud.
                "aud": "thorneai",
                "exp": now + 1800,
            },
            _private_pem,
            algorithm="RS256",
            headers={"kid": "test-kid"},
        )
        with pytest.raises(Exception):
            await _verify_token(token)


# ─── D3: SSE ticket flow tests ──────────────────────────────


class TestConsumeTicket:
    """Tests for the opaque SSE ticket consume path."""

    def _make_db(self, returning_row):
        """Build an AsyncSession mock whose execute() returns a row of (user_id,) or None."""
        db = AsyncMock()
        result = MagicMock()
        result.first = MagicMock(return_value=returning_row)
        db.execute = AsyncMock(return_value=result)
        db.commit = AsyncMock()
        return db

    @pytest.mark.asyncio
    async def test_valid_ticket_returns_user_id(self):
        from middleware.jwks_auth import _consume_ticket
        db = self._make_db(("user_42",))
        # 43-char base64url-encoded 256-bit value
        ticket = "a" * 43
        user_id = await _consume_ticket(db, ticket)
        assert user_id == "user_42"
        db.commit.assert_awaited_once()
        # Confirm the statement we issued is an UPDATE (atomic single-use),
        # not a SELECT — without atomic UPDATE the ticket could be replayed.
        executed_stmt = db.execute.await_args.args[0]
        assert "UPDATE" in str(executed_stmt).upper()

    @pytest.mark.asyncio
    async def test_replayed_ticket_rejected(self):
        from fastapi import HTTPException
        from middleware.jwks_auth import _consume_ticket
        # An already-consumed ticket: UPDATE matches no rows because
        # consumed_at IS NOT NULL — DB returns None.
        db = self._make_db(None)
        ticket = "a" * 43
        with pytest.raises(HTTPException) as exc:
            await _consume_ticket(db, ticket)
        assert exc.value.status_code == 401

    @pytest.mark.asyncio
    async def test_expired_ticket_rejected(self):
        from fastapi import HTTPException
        from middleware.jwks_auth import _consume_ticket
        # Same surface as replayed: UPDATE matches nothing, returns None.
        db = self._make_db(None)
        ticket = "a" * 43
        with pytest.raises(HTTPException) as exc:
            await _consume_ticket(db, ticket)
        assert exc.value.status_code == 401

    @pytest.mark.asyncio
    async def test_short_ticket_rejected_without_db_call(self):
        from fastapi import HTTPException
        from middleware.jwks_auth import _consume_ticket
        db = self._make_db(("user_1",))  # Should never be queried
        with pytest.raises(HTTPException) as exc:
            await _consume_ticket(db, "tiny")
        assert exc.value.status_code == 401
        db.execute.assert_not_called()

    @pytest.mark.asyncio
    async def test_empty_ticket_rejected_without_db_call(self):
        from fastapi import HTTPException
        from middleware.jwks_auth import _consume_ticket
        db = self._make_db(("user_1",))
        with pytest.raises(HTTPException) as exc:
            await _consume_ticket(db, "")
        assert exc.value.status_code == 401
        db.execute.assert_not_called()

    @pytest.mark.asyncio
    async def test_invalid_charset_ticket_rejected_without_db_call(self):
        """43-char ticket containing a non-base64url char must short-circuit.

        The DB UPDATE would never match such a value (we issue base64url
        secrets), so we reject pre-DB to avoid burning a query on garbage.
        """
        from fastapi import HTTPException
        from middleware.jwks_auth import _consume_ticket
        db = self._make_db(("user_1",))  # Should never be queried
        # 43 chars, but '!' is not in the base64url alphabet [A-Za-z0-9_-]
        bad_ticket = "a" * 42 + "!"
        with pytest.raises(HTTPException) as exc:
            await _consume_ticket(db, bad_ticket)
        assert exc.value.status_code == 401
        db.execute.assert_not_called()

    @pytest.mark.asyncio
    async def test_wrong_length_ticket_rejected_without_db_call(self):
        """44-char ticket (one too long) must short-circuit even if base64url."""
        from fastapi import HTTPException
        from middleware.jwks_auth import _consume_ticket
        db = self._make_db(("user_1",))
        with pytest.raises(HTTPException) as exc:
            await _consume_ticket(db, "a" * 44)
        assert exc.value.status_code == 401
        db.execute.assert_not_called()


# ─── Extended verify_token coverage ─────────────────────────


class TestVerifyTokenExtended:
    """Extended JWKS verification coverage — wrong issuer/audience, missing
    kid, unknown kid, leeway window, and other claim-validation edges."""

    @pytest.mark.asyncio
    async def test_wrong_audience_rejected(self):
        """Token signed with aud != 'thorneai' must 401."""
        from fastapi import HTTPException
        from middleware.jwks_auth import _verify_token
        token = _sign_token({"sub": "user_1", "aud": "wrong-audience"})
        with pytest.raises(HTTPException) as exc:
            await _verify_token(token)
        assert exc.value.status_code == 401

    @pytest.mark.asyncio
    async def test_wrong_issuer_rejected(self):
        """Token with iss != AUTH_APP_URL must 401."""
        from fastapi import HTTPException
        from middleware.jwks_auth import _verify_token
        now = int(time.time())
        token = jwt.encode(
            {
                "sub": "user_1",
                "iss": "https://evil.com",
                "aud": "thorneai",
                "iat": now,
                "exp": now + 1800,
            },
            _private_pem,
            algorithm="RS256",
            headers={"kid": "test-kid"},
        )
        with pytest.raises(HTTPException) as exc:
            await _verify_token(token)
        assert exc.value.status_code == 401

    @pytest.mark.asyncio
    async def test_missing_kid_rejected(self):
        """Token header without 'kid' claim must 401 with 'Token missing key ID'."""
        from fastapi import HTTPException
        from middleware.jwks_auth import _verify_token
        now = int(time.time())
        token = jwt.encode(
            {
                "sub": "user_1",
                "iss": "http://localhost:4000",
                "aud": "thorneai",
                "iat": now,
                "exp": now + 1800,
            },
            _private_pem,
            algorithm="RS256",
            # No 'kid' header
        )
        with pytest.raises(HTTPException) as exc:
            await _verify_token(token)
        assert exc.value.status_code == 401
        assert "key id" in exc.value.detail.lower() or "kid" in exc.value.detail.lower()

    @pytest.mark.asyncio
    async def test_unknown_kid_rejected_after_refetch(self, monkeypatch):
        """Token with kid not in JWKS triggers re-fetch then 401."""
        from fastapi import HTTPException
        from middleware.jwks_auth import _verify_token
        now = int(time.time())
        token = jwt.encode(
            {
                "sub": "user_1",
                "iss": "http://localhost:4000",
                "aud": "thorneai",
                "iat": now,
                "exp": now + 1800,
            },
            _private_pem,
            algorithm="RS256",
            headers={"kid": "kid-not-in-jwks"},
        )
        with pytest.raises(HTTPException) as exc:
            await _verify_token(token)
        assert exc.value.status_code == 401
        assert "unknown" in exc.value.detail.lower() or "key" in exc.value.detail.lower()

    @pytest.mark.asyncio
    async def test_token_within_leeway_passes(self):
        """Token expired 10s ago is still valid because leeway=30 allows it."""
        from middleware.jwks_auth import _verify_token
        now = int(time.time())
        token = jwt.encode(
            {
                "sub": "user_leeway",
                "iss": "http://localhost:4000",
                "aud": "thorneai",
                "iat": now - 100,
                # exp 10s in the past — within 30s leeway
                "exp": now - 10,
            },
            _private_pem,
            algorithm="RS256",
            headers={"kid": "test-kid"},
        )
        user_id = await _verify_token(token)
        assert user_id == "user_leeway"

    @pytest.mark.asyncio
    async def test_token_beyond_leeway_rejected(self):
        """Token expired 60s ago is rejected — beyond 30s leeway."""
        from fastapi import HTTPException
        from middleware.jwks_auth import _verify_token
        now = int(time.time())
        token = jwt.encode(
            {
                "sub": "user_1",
                "iss": "http://localhost:4000",
                "aud": "thorneai",
                "iat": now - 100,
                # exp 60s in the past — beyond 30s leeway
                "exp": now - 60,
            },
            _private_pem,
            algorithm="RS256",
            headers={"kid": "test-kid"},
        )
        with pytest.raises(HTTPException) as exc:
            await _verify_token(token)
        assert exc.value.status_code == 401


# ─── JWKS cache behaviour tests ─────────────────────────────


def _build_jwks_mock_with_counter(monkeypatch, raise_first_n: int = 0):
    """Replace _get_http_client with a mock client that counts get() calls.

    Returns the mock_client so tests can read ``mock_client.get.call_count``.
    Setting ``raise_first_n>0`` makes the first N calls raise an httpx error,
    after which subsequent calls succeed.
    """
    import httpx as _httpx

    call_state = {"count": 0}

    async def fake_get(url, *args, **kwargs):
        call_state["count"] += 1
        if call_state["count"] <= raise_first_n:
            raise _httpx.ConnectError("simulated upstream failure")
        resp = MagicMock()
        resp.json.return_value = _make_jwks_response()
        resp.raise_for_status = MagicMock()
        return resp

    mock_client = AsyncMock()
    mock_client.get = AsyncMock(side_effect=fake_get)
    mock_client.aclose = AsyncMock()
    mock_client._call_state = call_state  # expose for assertions

    monkeypatch.setattr("middleware.jwks_auth._get_http_client", lambda: mock_client)
    return mock_client


class TestJwksCache:
    """Verify the JWKS cache, negative cache, stale-while-error fallback,
    and concurrent refresh deduplication described in jwks_auth.py."""

    @pytest.mark.asyncio
    async def test_cache_hit_avoids_second_fetch(self, monkeypatch):
        from middleware.jwks_auth import _get_signing_key, _reset_cache
        await _reset_cache()
        client = _build_jwks_mock_with_counter(monkeypatch)

        # First call — cold cache, must fetch
        await _get_signing_key("test-kid")
        assert client._call_state["count"] == 1

        # Second call — warm cache, must NOT fetch
        await _get_signing_key("test-kid")
        assert client._call_state["count"] == 1

    @pytest.mark.asyncio
    async def test_unknown_kid_refetches_then_raises(self, monkeypatch):
        """A kid not in the cache triggers a fetch; if still missing, 401."""
        from fastapi import HTTPException
        from middleware.jwks_auth import _get_signing_key, _reset_cache
        await _reset_cache()
        client = _build_jwks_mock_with_counter(monkeypatch)

        # Pre-populate cache with one fetch
        await _get_signing_key("test-kid")
        assert client._call_state["count"] == 1

        # The mock always returns JWKS with only "test-kid". Asking for a new
        # kid should trigger a refetch (cache miss) and then raise.
        with pytest.raises(HTTPException) as exc:
            await _get_signing_key("nonexistent-kid")
        assert exc.value.status_code == 401
        # A re-fetch should have been attempted
        assert client._call_state["count"] >= 2

    @pytest.mark.asyncio
    async def test_negative_cache_short_circuits_after_failure(self, monkeypatch):
        """When fetch fails and no stale key exists, subsequent calls within
        30s do NOT re-attempt the upstream."""
        from fastapi import HTTPException
        from middleware.jwks_auth import _get_signing_key, _reset_cache
        await _reset_cache()
        client = _build_jwks_mock_with_counter(monkeypatch, raise_first_n=10)

        # First call fails — populates negative cache
        with pytest.raises(HTTPException):
            await _get_signing_key("any-kid")
        first_count = client._call_state["count"]
        assert first_count >= 1

        # Immediate second call should NOT re-attempt upstream — should 401 from negative cache
        with pytest.raises(HTTPException):
            await _get_signing_key("any-kid")
        # Call count must NOT have increased
        assert client._call_state["count"] == first_count

    @pytest.mark.asyncio
    async def test_stale_while_error_serves_cached_key(self, monkeypatch):
        """If the cache holds key K and a refresh fails, a verify call for kid=K
        should still succeed (serve stale)."""
        from middleware.jwks_auth import _get_signing_key, _reset_cache
        import middleware.jwks_auth as ja
        await _reset_cache()

        # First, populate cache with a successful fetch
        client_ok = _build_jwks_mock_with_counter(monkeypatch)
        key1 = await _get_signing_key("test-kid")
        assert key1 is not None

        # Force cache to be considered "expired" by rewinding time.
        # Then swap http client to a failing one. Stale-while-error should serve cached.
        monkeypatch.setattr(ja, "_jwks_cache_time", time.time() - 99999)
        _build_jwks_mock_with_counter(monkeypatch, raise_first_n=99)

        key_after = await _get_signing_key("test-kid")
        # Stale fallback returned the same cached key
        assert key_after is not None

    @pytest.mark.asyncio
    async def test_concurrent_refresh_dedups_to_single_fetch(self, monkeypatch):
        """5 concurrent _get_signing_key calls for the same uncached kid trigger
        only ONE upstream fetch (lock + double-checked-locking)."""
        import asyncio
        from middleware.jwks_auth import _get_signing_key, _reset_cache
        await _reset_cache()
        client = _build_jwks_mock_with_counter(monkeypatch)

        # Fire 5 concurrent calls for the same kid
        results = await asyncio.gather(
            *[_get_signing_key("test-kid") for _ in range(5)],
            return_exceptions=True,
        )
        # All 5 should have succeeded
        for r in results:
            assert not isinstance(r, Exception), f"Expected success, got {r!r}"

        # Only ONE upstream fetch should have happened
        assert client._call_state["count"] == 1, (
            f"Expected 1 fetch under lock dedup, got {client._call_state['count']}"
        )


# ─── Cookie vs header extraction tests ──────────────────────


class TestGetCurrentUserId:
    """Verify _get_current_user_id reads from header OR cookie correctly."""

    def _make_request(self, cookies=None):
        """Build a minimal FastAPI Request mock for the dep."""
        from unittest.mock import MagicMock
        request = MagicMock()
        request.cookies = cookies or {}
        request.url.path = "/test"
        return request

    @pytest.mark.asyncio
    async def test_header_token_resolved(self):
        from fastapi.security import HTTPAuthorizationCredentials
        from middleware.jwks_auth import _get_current_user_id
        token = _sign_token({"sub": "user_header"})
        creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)
        req = self._make_request()
        user_id = await _get_current_user_id(req, creds)
        assert user_id == "user_header"

    @pytest.mark.asyncio
    async def test_cookie_token_resolved(self):
        from middleware.jwks_auth import _get_current_user_id
        token = _sign_token({"sub": "user_cookie"})
        req = self._make_request(cookies={"access_token": token})
        user_id = await _get_current_user_id(req, None)
        assert user_id == "user_cookie"

    @pytest.mark.asyncio
    async def test_header_takes_precedence_over_cookie(self):
        """When both are present, the Authorization header wins (current impl)."""
        from fastapi.security import HTTPAuthorizationCredentials
        from middleware.jwks_auth import _get_current_user_id
        header_token = _sign_token({"sub": "from_header"})
        cookie_token = _sign_token({"sub": "from_cookie"})
        creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=header_token)
        req = self._make_request(cookies={"access_token": cookie_token})
        user_id = await _get_current_user_id(req, creds)
        assert user_id == "from_header"

    @pytest.mark.asyncio
    async def test_neither_header_nor_cookie_rejects(self):
        from fastapi import HTTPException
        from middleware.jwks_auth import _get_current_user_id
        req = self._make_request()
        with pytest.raises(HTTPException) as exc:
            await _get_current_user_id(req, None)
        assert exc.value.status_code == 401
        assert "not authenticated" in exc.value.detail.lower()


# ─── Org-context resolver tests ─────────────────────────────


class TestResolveOrgContext:
    """Tests for _resolve_org_context — covers active/missing/wrong org cases."""

    def _make_user(self, user_id="user_1", active_org_id=None):
        user = MagicMock()
        user.id = user_id
        user.active_organization_id = active_org_id
        return user

    def _make_db_for_active_org(self, user_id, org_id, *, has_membership: bool = True):
        """Build an AsyncSession mock that simulates the two queries
        _resolve_org_context issues: (1) lookup of active_organization_id and
        (2) the join to fetch (membership, organization)."""
        from unittest.mock import MagicMock as MM
        # First query — active_organization_id lookup
        first_result = MM()
        first_result.scalar_one_or_none = MM(return_value=org_id)
        # Second query — membership join
        second_result = MM()
        if has_membership:
            membership = MM()
            membership.organization_id = org_id
            membership.user_id = user_id
            membership.status = "ACTIVE"
            organization = MM()
            organization.id = org_id
            second_result.first = MM(return_value=(membership, organization))
        else:
            second_result.first = MM(return_value=None)

        db = AsyncMock()
        db.execute = AsyncMock(side_effect=[first_result, second_result])
        return db

    @pytest.mark.asyncio
    async def test_active_membership_returns_context(self):
        from middleware.jwks_auth import _resolve_org_context
        user = self._make_user("user_1", active_org_id="org_1")
        db = self._make_db_for_active_org("user_1", "org_1", has_membership=True)

        ctx = await _resolve_org_context(db, user)
        assert ctx.user is user
        assert ctx.organization.id == "org_1"

    @pytest.mark.asyncio
    async def test_no_active_organization_400(self):
        from fastapi import HTTPException
        from middleware.jwks_auth import _resolve_org_context
        user = self._make_user("user_1", active_org_id=None)
        # Active org lookup returns None
        db = self._make_db_for_active_org("user_1", None, has_membership=False)

        with pytest.raises(HTTPException) as exc:
            await _resolve_org_context(db, user)
        assert exc.value.status_code == 400
        assert "active organization" in exc.value.detail.lower()

    @pytest.mark.asyncio
    async def test_active_org_set_but_no_membership_403(self):
        """User has active_org pointing somewhere they're not a member of."""
        from fastapi import HTTPException
        from middleware.jwks_auth import _resolve_org_context
        user = self._make_user("user_1", active_org_id="org_other")
        db = self._make_db_for_active_org("user_1", "org_other", has_membership=False)

        with pytest.raises(HTTPException) as exc:
            await _resolve_org_context(db, user)
        assert exc.value.status_code == 403

    @pytest.mark.asyncio
    async def test_invited_membership_treated_as_403(self):
        """Membership row exists but status != ACTIVE — query filter excludes
        non-ACTIVE rows so the join returns None → 403."""
        from fastapi import HTTPException
        from middleware.jwks_auth import _resolve_org_context
        user = self._make_user("user_invited", active_org_id="org_1")
        # has_membership=False simulates the WHERE status='ACTIVE' filter
        # filtering out an INVITED row.
        db = self._make_db_for_active_org("user_invited", "org_1", has_membership=False)

        with pytest.raises(HTTPException) as exc:
            await _resolve_org_context(db, user)
        assert exc.value.status_code == 403


# ─── _consume_ticket extended (atomic UPDATE only matches once) ───


class TestConsumeTicketExtended:
    """Additional consume_ticket coverage — atomic UPDATE matches at most one row."""

    @pytest.mark.asyncio
    async def test_concurrent_consume_only_one_wins(self):
        """Two concurrent consumes against the same ticket: the DB UPDATE
        serialises the row update so only one transaction sees ``consumed_at IS NULL``.
        We simulate this at the mock level by giving exactly one execute() the
        winning row and the other None."""
        import asyncio
        from fastapi import HTTPException
        from unittest.mock import MagicMock as MM
        from middleware.jwks_auth import _consume_ticket

        # Two separate mock DBs (each call gets its own session in real code).
        # First "wins" — UPDATE matches and returns a row.
        winning_result = MM()
        winning_result.first = MM(return_value=("user_winner",))
        db_winner = AsyncMock()
        db_winner.execute = AsyncMock(return_value=winning_result)
        db_winner.commit = AsyncMock()
        db_winner.rollback = AsyncMock()

        # Second "loses" — UPDATE matches no row (already consumed).
        losing_result = MM()
        losing_result.first = MM(return_value=None)
        db_loser = AsyncMock()
        db_loser.execute = AsyncMock(return_value=losing_result)
        db_loser.commit = AsyncMock()
        db_loser.rollback = AsyncMock()

        ticket = "a" * 43

        async def _consume_winner():
            return await _consume_ticket(db_winner, ticket)

        async def _consume_loser():
            try:
                return await _consume_ticket(db_loser, ticket)
            except HTTPException as e:
                return e

        winner_result, loser_result = await asyncio.gather(
            _consume_winner(), _consume_loser()
        )
        assert winner_result == "user_winner"
        assert isinstance(loser_result, HTTPException)
        assert loser_result.status_code == 401
