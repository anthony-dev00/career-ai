"""
RS256 JWKS-based JWT authentication middleware.

Replaces the HS256 shared-secret validation in auth.py.
Validates access tokens against apps/auth's public JWKS endpoint.

D3: SSE endpoints use the opaque-ticket dependencies
``get_current_user_from_ticket`` / ``get_current_org_user_from_ticket``
instead of accepting raw JWTs in the query string. See
``apps/web/src/app/api/auth/sse-ticket/route.ts`` for the issuing endpoint and
``packages/db/prisma/schema.prisma`` SseTicket model for the design rationale.
"""

import asyncio
import datetime
import os
import re
import time
from dataclasses import dataclass
from typing import Optional

from datetime import timezone

import httpx
import jwt
from jwt import PyJWK
from fastapi import Depends, HTTPException, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from loguru import logger
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_async_db
from app.models import OrganizationMembers, Organizations, SseTickets, Users

security = HTTPBearer(auto_error=False)

def _get_auth_issuer() -> str:
    """Read AUTH_APP_URL lazily — normalize trailing slash to match token issuer claim."""
    raw = os.getenv("AUTH_APP_URL", "http://localhost:4000")
    return raw.rstrip("/")


def _get_jwks_url() -> str:
    """JWKS URL is DERIVED from AUTH_APP_URL — not a separate env var.

    Previously this read AUTH_JWKS_URL independently, which let an env-injection
    or misconfigured deploy point JWKS at an attacker-controlled endpoint while
    AUTH_APP_URL (and therefore the verified `iss` claim) still pointed at the
    real auth service. Tying the two together closes that drift.

    AUTH_JWKS_URL_OVERRIDE is honored only in non-production environments
    (tests that need to inject a mocked discovery endpoint). A production
    deploy that accidentally sets it gets a loud startup failure rather than
    a silent JWKS redirect to an attacker endpoint.
    """
    override = os.getenv("AUTH_JWKS_URL_OVERRIDE")
    if override:
        env = os.getenv("ENVIRONMENT", os.getenv("NODE_ENV", "development"))
        if env == "production":
            raise RuntimeError(
                "AUTH_JWKS_URL_OVERRIDE must not be set in production — "
                "it allows JWKS redirection to arbitrary endpoints."
            )
        return override
    return f"{_get_auth_issuer()}/.well-known/jwks.json"


def _get_jwt_audience() -> str:
    """Read JWT_AUDIENCE from env (matches apps/auth's config default 'thorneai').

    Hardcoding the literal couples the two services to a string and silently
    breaks verification if the operator bumps JWT_AUDIENCE on apps/auth.
    """
    return os.getenv("JWT_AUDIENCE", "thorneai")


# ─── JWKS Cache ──────────────────────────────────────────────

_jwks_cache: dict[str, PyJWK] = {}
_jwks_cache_time: float = 0
# 10 minutes — short enough for emergency key rotation to heal quickly,
# protected against availability cliffs by the stale-while-error fallback
# below. Was 3600 (1h), which made active rotation uncomfortably wide.
_JWKS_CACHE_TTL = 600

# Monotonic version counter for the cache. Incremented on every successful
# refresh. Used by the double-checked-locking path in ``_get_signing_key`` to
# detect predecessor refreshes without depending on ``time.time()`` resolution
# — two coroutines snapshotting the same wall clock would race on a timestamp
# comparison; an integer counter is collision-free.
_jwks_cache_version: int = 0

# Negative cache: when JWKS fetch fails, cache the failure for this long to
# prevent cascading requests on every incoming auth check.
_NEGATIVE_CACHE_TTL = 30  # seconds
_negative_cache_time: float = 0
_jwks_lock: asyncio.Lock | None = None


def _get_jwks_lock() -> asyncio.Lock:
    """Lazily create the asyncio.Lock to avoid binding to a dead event loop at import time.

    Thread-safety: this lazy init relies on the single-threaded asyncio event
    loop guarantee — the ``if _jwks_lock is None`` check and assignment are
    not interleavable while no ``await`` runs between them. Switching the
    deployment to multi-threaded uvicorn workers (as opposed to multi-process)
    would break this assumption: two OS threads could race past the None check
    and create two different Lock instances. Workers today run as separate
    processes (each with its own event loop), so the assumption holds.
    """
    global _jwks_lock
    if _jwks_lock is None:
        _jwks_lock = asyncio.Lock()
    return _jwks_lock


_http_client: httpx.AsyncClient | None = None


def _get_http_client() -> httpx.AsyncClient:
    global _http_client
    if _http_client is None:
        _http_client = httpx.AsyncClient(timeout=10.0)
    return _http_client


async def _fetch_jwks() -> dict[str, PyJWK]:
    """Fetch JWKS from apps/auth and return a dict of kid -> PyJWK."""
    global _jwks_cache, _jwks_cache_time, _negative_cache_time, _jwks_cache_version
    jwks_url = _get_jwks_url()
    logger.info("Fetching JWKS from {}", jwks_url)

    client = _get_http_client()
    response = await client.get(jwks_url)
    response.raise_for_status()
    jwks_data = response.json()

    keys = {}
    for key_data in jwks_data.get("keys", []):
        kid = key_data.get("kid")
        if kid:
            keys[kid] = PyJWK(key_data)

    _jwks_cache = keys
    _jwks_cache_time = time.time()
    _jwks_cache_version += 1
    _negative_cache_time = 0  # clear negative cache on success
    logger.info("JWKS cache refreshed, {} keys loaded", len(keys))
    return keys


async def _get_signing_key(kid: str) -> PyJWK:
    """Get the signing key for a given kid, with caching and re-fetch on miss."""
    global _jwks_cache, _jwks_cache_time, _negative_cache_time

    cache_expired = (time.time() - _jwks_cache_time) > _JWKS_CACHE_TTL

    if not cache_expired and kid in _jwks_cache:
        return _jwks_cache[kid]

    # If we recently failed to fetch JWKS, don't retry immediately
    if _negative_cache_time and (time.time() - _negative_cache_time) < _NEGATIVE_CACHE_TTL:
        if kid in _jwks_cache:
            # Serve stale key if available
            return _jwks_cache[kid]
        # 503 (not 401): apps/auth being unreachable is a transient infra
        # failure, not a per-user credential problem. 401 trains clients to
        # retry-without-auth (e.g. clear cookies and prompt sign-in), which
        # is the wrong reaction when our trust anchor is just down.
        raise HTTPException(
            status_code=503, detail="Authentication service temporarily unavailable"
        )

    # Cache miss or expired — re-fetch under lock to prevent thundering herd.
    # Snapshot the cache version BEFORE acquiring the lock so we can detect
    # whether a predecessor coroutine refreshed while we were waiting.
    # Using an integer version counter (not a timestamp) avoids the
    # sub-microsecond clock-collision edge where two coroutines see the same
    # ``time.time()`` reading and the inequality misses a refresh.
    cache_version_before_lock = _jwks_cache_version

    async with _get_jwks_lock():
        # Double-check after acquiring lock. Two cases let us short-circuit
        # the (potentially slow) JWKS fetch:
        #   1. The cache was refreshed by a predecessor while we waited.
        #      ``_jwks_cache_version > cache_version_before_lock`` proves that
        #      a fetch completed under the lock that we were waiting for.
        #      If our kid is now present, return it. If it is *still* missing
        #      after a fresh fetch, the kid genuinely does not exist on the
        #      authorisation server — raise immediately rather than burning
        #      another fetch on a kid we already know is unknown.
        #   2. The cache is still fresh by TTL and our kid is in it (handles
        #      the rare case where ``cache_expired`` flipped between the
        #      pre-lock check and lock acquisition).
        if _jwks_cache_version > cache_version_before_lock:
            if kid in _jwks_cache:
                return _jwks_cache[kid]
            raise HTTPException(status_code=401, detail="Unknown signing key")
        if not (time.time() - _jwks_cache_time) > _JWKS_CACHE_TTL and kid in _jwks_cache:
            return _jwks_cache[kid]

        try:
            keys = await _fetch_jwks()
        except Exception as e:
            _negative_cache_time = time.time()
            logger.error("JWKS fetch failed: {}", e)
            # Serve stale key if available
            if kid in _jwks_cache:
                logger.warning("Serving stale JWKS key for kid={}", kid)
                return _jwks_cache[kid]
            # 503 (not 401): see explanation above on the negative-cache
            # short-circuit. Same trust-anchor-down condition.
            raise HTTPException(
                status_code=503, detail="Unable to fetch signing keys"
            )

        if kid not in keys:
            raise HTTPException(
                status_code=401, detail="Unknown signing key"
            )

        return keys[kid]


async def _reset_cache():
    """Reset the JWKS cache and close the HTTP client (for testing).

    Test-only. MUST only be called from a synchronous test fixture (or one
    that has otherwise quiesced the event loop) — it nullifies ``_jwks_lock``
    without holding it, which would race with any in-flight ``_get_signing_key``
    call. Today's pytest harness invokes this via
    ``asyncio.get_event_loop().run_until_complete(_reset_cache())`` between
    tests, which is safe because no other async work runs in that window.
    """
    global _jwks_cache, _jwks_cache_time, _jwks_cache_version, _negative_cache_time, _http_client, _jwks_lock
    _jwks_cache = {}
    _jwks_cache_time = 0
    _jwks_cache_version = 0
    _negative_cache_time = 0
    if _http_client is not None:
        await _http_client.aclose()
        _http_client = None
    _jwks_lock = None


# ─── Token Verification ─────────────────────────────────────


@dataclass
class CurrentOrganizationContext:
    user: Users
    organization: Organizations
    membership: OrganizationMembers


async def _decode_and_verify(token: str) -> dict:
    """Core RS256 JWT verification — returns decoded payload dict.

    Shared by ``_verify_token`` and ``_verify_token_with_expiry``.
    """
    try:
        header = jwt.get_unverified_header(token)
        kid = header.get("kid")
        alg = header.get("alg")

        if alg != "RS256":
            raise HTTPException(
                status_code=401, detail="Invalid token algorithm"
            )

        if not kid:
            raise HTTPException(
                status_code=401, detail="Token missing key ID"
            )

        signing_key = await _get_signing_key(kid)

        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            options={
                "verify_exp": True,
                "verify_iss": True,
                "verify_aud": True,
                "require": ["sub", "exp", "iss", "aud"],
            },
            issuer=_get_auth_issuer(),
            audience=_get_jwt_audience(),
            leeway=30,  # 30-second clock skew tolerance
        )

        if not payload.get("sub"):
            raise HTTPException(
                status_code=401, detail="Invalid token: no user ID found"
            )

        return payload

    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.InvalidTokenError:
        logger.debug("Invalid token error during verification")
        raise HTTPException(status_code=401, detail="Invalid authentication token")
    except HTTPException:
        raise
    except Exception:
        logger.exception("Unexpected error during token verification")
        raise HTTPException(status_code=401, detail="Authentication failed")


async def _verify_token(token: str) -> str:
    """Verify RS256 JWT token and return user ID."""
    payload = await _decode_and_verify(token)
    return payload["sub"]


async def _verify_token_with_expiry(token: str) -> tuple[str, int]:
    """Verify RS256 JWT token and return (user_id, exp_timestamp)."""
    payload = await _decode_and_verify(token)
    return payload["sub"], int(payload["exp"])


# ─── FastAPI Dependencies ────────────────────────────────────


async def _get_current_user_id(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> str:
    """Extract user ID from RS256 JWT token (header or cookie)."""
    token = None
    if credentials:
        token = credentials.credentials
    elif "access_token" in request.cookies:
        token = request.cookies["access_token"]

    if not token:
        logger.warning("Missing auth token for path={}", request.url.path)
        raise HTTPException(status_code=401, detail="Not authenticated")

    logger.debug("Resolved token from request for JWKS auth flow")
    return await _verify_token(token)


async def get_current_user(
    user_id: str = Depends(_get_current_user_id),
    db: AsyncSession = Depends(get_async_db),
) -> Users:
    """Get the full user object from user ID and verify it exists in database."""
    result = await db.execute(select(Users).where(Users.id == user_id))
    user = result.scalar_one_or_none()

    if not user:
        logger.warning("get_current_user user not found user_id={}", user_id)
        raise HTTPException(status_code=404, detail="User not found")

    logger.debug("get_current_user resolved user_id={}", user_id)
    return user


async def get_current_user_from_token(
    token: str = Query(..., description="JWT token for authentication"),
    db: AsyncSession = Depends(get_async_db),
) -> Users:
    """DEPRECATED: legacy SSE auth via JWT in query string.

    Use ``get_current_user_from_ticket`` instead — JWTs in URLs leak via
    referer headers, browser history, web-server access logs, and CDN edge
    logs. Retained only for tests and any clients that have not yet migrated.

    TODO(2026-07-15): Remove after all SSE clients migrate to the ticket flow.
    """
    logger.warning(
        "Deprecated SSE token-in-query auth used; clients should migrate to /api/auth/sse-ticket"
    )
    user_id = await _verify_token(token)

    result = await db.execute(select(Users).where(Users.id == user_id))
    user = result.scalar_one_or_none()

    if not user:
        logger.warning("get_current_user_from_token user not found user_id={}", user_id)
        raise HTTPException(status_code=404, detail="User not found")

    logger.debug("get_current_user_from_token resolved user_id={}", user_id)
    return user


# ─── D3: Opaque ticket flow for SSE auth ────────────────────


# Tickets issued by ``apps/web/src/app/api/auth/sse-ticket/route.ts`` are
# exactly 43 base64url characters: 32 random bytes encoded with no padding
# (32 * 4 / 3 = 42.67 → ceil 43). If that issuing endpoint ever changes the
# secret length, update both this constant *and* the matching length on the
# Node side (``randomBytes(32)``). The two sides MUST agree or all tickets
# silently 401.
_SSE_TICKET_LENGTH = 43

# Compiled once at module load. Charset matches the base64url alphabet
# ``[A-Za-z0-9_-]``; using ``re.fullmatch`` short-circuits on the first
# offending char and is faster than a Python for-loop on the hot path.
# The ``{N}`` repetition is interpolated from ``_SSE_TICKET_LENGTH`` so the
# two stay coupled — a future change to the constant propagates here
# automatically. ``fullmatch`` implicitly anchors both ends, so no ``^``
# prefix is needed; ``\Z`` is retained for clarity.
_SSE_TICKET_PATTERN = re.compile(
    rf"[A-Za-z0-9_-]{{{_SSE_TICKET_LENGTH}}}\Z"
)


async def _consume_ticket(db: AsyncSession, ticket: str) -> str:
    """Atomically consume an SSE ticket, returning the user_id.

    Uses ``UPDATE ... WHERE consumed_at IS NULL AND expires_at > NOW()
    RETURNING user_id`` so that a race between two concurrent SSE opens
    cannot both succeed: Postgres serialises the row update and only the
    first transaction sees ``consumed_at IS NULL``.

    Single-use is critical: replays of a captured ticket (referer log scrape,
    proxy log) must fail. The 30-second TTL bounds the worst-case window
    even if the consume step is bypassed somehow.
    """
    # Validate shape (length + charset) BEFORE touching the DB. A malformed
    # ticket would never match the UPDATE, so issuing the query is wasted
    # work and obscures real attacks in DB logs. We log the actual length on
    # reject so a future issuer-side length change is debuggable instead of
    # showing up as an opaque wave of 401s.
    if not ticket or len(ticket) != _SSE_TICKET_LENGTH:
        logger.warning(
            "SSE ticket rejected: bad length got={} expected={}",
            len(ticket) if ticket else 0,
            _SSE_TICKET_LENGTH,
        )
        raise HTTPException(status_code=401, detail="Invalid SSE ticket")
    if not _SSE_TICKET_PATTERN.fullmatch(ticket):
        logger.warning("SSE ticket rejected: bad charset")
        raise HTTPException(status_code=401, detail="Invalid SSE ticket")

    now = datetime.datetime.now(timezone.utc)
    stmt = (
        update(SseTickets)
        .where(
            SseTickets.id == ticket,
            SseTickets.consumed_at.is_(None),
            SseTickets.expires_at > now,
        )
        .values(consumed_at=now)
        .returning(SseTickets.user_id)
    )
    result = await db.execute(stmt)
    row = result.first()

    if not row:
        # No matching unconsumed, unexpired row — could be: never-existed,
        # already-consumed (replay), or expired. All map to 401 to avoid
        # leaking which case it was. Roll back so the empty UPDATE does not
        # commit alongside any other work the caller queued on this session.
        await db.rollback()
        logger.warning("SSE ticket consume failed (unknown/replayed/expired)")
        raise HTTPException(status_code=401, detail="Invalid or expired SSE ticket")

    # Commit AFTER validating the row to avoid flushing an empty transaction
    # on every rejected ticket and to prevent silently committing unrelated
    # work that a future caller might queue on the same session before this
    # function runs.
    await db.commit()
    return row[0]


async def get_current_user_from_ticket(
    ticket: str = Query(
        ...,
        description="Single-use SSE auth ticket from POST /api/auth/sse-ticket",
    ),
    db: AsyncSession = Depends(get_async_db),
) -> Users:
    """Authenticate an SSE EventSource request via opaque ticket.

    Replaces the legacy ``get_current_user_from_token`` flow, which placed the
    raw access JWT in the query string. See module docstring for rationale.
    """
    user_id = await _consume_ticket(db, ticket)

    result = await db.execute(select(Users).where(Users.id == user_id))
    user = result.scalar_one_or_none()

    if not user:
        logger.warning("get_current_user_from_ticket user not found user_id={}", user_id)
        raise HTTPException(status_code=404, detail="User not found")

    logger.debug("get_current_user_from_ticket resolved user_id={}", user_id)
    return user


async def _resolve_org_context(
    db: AsyncSession,
    user: Users,
    organization_id: Optional[str] = None,
) -> CurrentOrganizationContext:
    logger.debug("Resolving org context user_id={} requested_org_id={}", user.id, organization_id)

    target_org_id = organization_id

    if not target_org_id:
        active_org_result = await db.execute(
            select(Users.active_organization_id).where(Users.id == user.id)
        )
        target_org_id = active_org_result.scalar_one_or_none()

    if not target_org_id:
        logger.warning("No active organization selected user_id={}", user.id)
        raise HTTPException(status_code=400, detail="Active organization not selected")

    stmt = (
        select(OrganizationMembers, Organizations)
        .join(Organizations, OrganizationMembers.organization_id == Organizations.id)
        .where(
            OrganizationMembers.organization_id == target_org_id,
            OrganizationMembers.user_id == user.id,
            OrganizationMembers.status == "ACTIVE",
        )
    )
    result = await db.execute(stmt)
    row = result.first()

    if not row:
        logger.warning("No active membership found user_id={} organization_id={}", user.id, target_org_id)
        raise HTTPException(status_code=403, detail="Organization membership not found")

    membership, organization = row
    return CurrentOrganizationContext(user=user, organization=organization, membership=membership)


async def get_current_org_user(
    user: Users = Depends(get_current_user),
    db: AsyncSession = Depends(get_async_db),
) -> CurrentOrganizationContext:
    logger.debug("get_current_org_user called for user_id={}", user.id)
    return await _resolve_org_context(db, user)


async def get_current_org_user_from_token(
    token: str = Query(..., description="JWT token for authentication"),
    db: AsyncSession = Depends(get_async_db),
) -> CurrentOrganizationContext:
    """DEPRECATED: see ``get_current_user_from_token``. Use the ticket variant."""
    logger.debug("get_current_org_user_from_token called with token subject param")
    user = await get_current_user_from_token(token, db)
    return await _resolve_org_context(db, user)


async def get_current_org_user_from_ticket(
    ticket: str = Query(
        ...,
        description="Single-use SSE auth ticket from POST /api/auth/sse-ticket",
    ),
    db: AsyncSession = Depends(get_async_db),
) -> CurrentOrganizationContext:
    """Org-scoped SSE auth via opaque ticket. Replaces ``get_current_org_user_from_token``."""
    logger.debug("get_current_org_user_from_ticket called")
    user = await get_current_user_from_ticket(ticket, db)
    return await _resolve_org_context(db, user)
