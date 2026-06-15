"""CostEvent sink — Postgres dual-write companion to OTel cost metrics.

Python mirror of `packages/cost-sink/src/sink.ts`. Fire-and-forget by
design: the call site's hot path is never blocked, and DB failures are
swallowed with a structured loguru warn so a flaky DB never breaks a
user-facing request. Ordering doesn't matter — dashboards read aggregates.

Why dual-write: OTel goes to Better Stack with short retention (good for
real-time alerting). Postgres holds forever for finance / MRR / audits.

PII-FREE BY POLICY. Callers MUST NOT pass user names, emails, prompts,
or transcript content. `metadata` is for finish_reason, endpoint, region,
batch_size — counters and labels only.
"""

from __future__ import annotations

import asyncio
import datetime as _dt
import math
import os
import uuid
from typing import Any, Literal, Optional

from loguru import logger
from sqlalchemy import text

from .source_modules import ServiceType


# Allowlist of tables this sink is permitted to write to. The current
# design only ever inserts into `cost_events`, but the allowlist exists
# to make the f-string-interpolated identifier below obviously safe to
# future readers — and to fail fast if anyone ever points _TABLE at a
# user-controlled or unexpected value.
_ALLOWED_TABLES: frozenset[str] = frozenset({"cost_events"})
_TABLE: str = "cost_events"
assert _TABLE in _ALLOWED_TABLES, (
    f"cost_sink._TABLE must be in _ALLOWED_TABLES; got {_TABLE!r}"
)


def _generate_event_id() -> str:
    """Generate an opaque event id.

    Format split with the Node side, by design:
        - Node: cuid v1, e.g. `c1a2b3c4d5e6f7g8h9i0j1k2l` — 25 chars,
          prefix `c` + 24 base36 lowercase chars (Prisma `@default(cuid())`).
        - Python: `c_` + 32-char uuid4 hex, e.g. `c_a1b2c3d4e5f67890a1b2c3d4e5f67890`.

    The two namespaces don't overlap: cuid is base36 (`a-z0-9`) without an
    underscore, uuid4 hex is base16 (`0-9a-f`) and we always prepend `c_`.
    Either form fits the Postgres `TEXT` column for `cost_events.id`.

    Read-side code that needs to know which service emitted a row can
    cheaply infer it from `id.startswith("c_") → Python` vs `not → Node`,
    but the canonical "who emitted this" pivot is `service_type` /
    `provider` / `source_module`, not the id format.
    """
    return f"c_{uuid.uuid4().hex}"


def _resolve_environment() -> Optional[str]:
    return os.getenv("ENVIRONMENT") or os.getenv("NODE_ENV") or None


def _is_finite_nonneg(value: float) -> bool:
    if value is None:
        return False
    try:
        f = float(value)
    except (TypeError, ValueError):
        return False
    if math.isnan(f) or math.isinf(f):
        return False
    return f >= 0


async def _insert_cost_event(row: dict[str, Any]) -> None:
    """Run the actual insert against the shared async engine.

    Uses a fresh AsyncSession per call to stay isolated from any outer
    transaction the caller may be running. Imports `AsyncSessionLocal`
    lazily so this module remains importable in test/CI contexts where
    the DB env isn't configured.
    """
    try:
        from app.database import AsyncSessionLocal
    except Exception:  # pragma: no cover - defensive
        logger.warning("[cost-sink] AsyncSessionLocal unavailable; skipping insert")
        return

    # _TABLE is gated by the _ALLOWED_TABLES allowlist above; the assert
    # at module load fails the import if anyone widens it without thought.
    # All :param values flow through SQLAlchemy's parameter binder — only
    # the table identifier itself is interpolated, and only from the
    # allowlist.
    if _TABLE not in _ALLOWED_TABLES:
        raise RuntimeError(
            f"cost_sink: _TABLE {_TABLE!r} not in allowlist; refusing insert"
        )

    stmt = text(
        f"""
        INSERT INTO {_TABLE} (
            id,
            occurred_at,
            organization_id,
            user_id,
            service_type,
            provider,
            model,
            source_module,
            source_type,
            source_id,
            unit_primary_type,
            unit_primary_count,
            unit_secondary_type,
            unit_secondary_count,
            request_count,
            usd_amount,
            pricing_version,
            region,
            environment,
            metadata,
            created_at
        ) VALUES (
            :id,
            :occurred_at,
            :organization_id,
            :user_id,
            :service_type,
            :provider,
            :model,
            :source_module,
            :source_type,
            :source_id,
            :unit_primary_type,
            :unit_primary_count,
            :unit_secondary_type,
            :unit_secondary_count,
            :request_count,
            :usd_amount,
            :pricing_version,
            :region,
            :environment,
            CAST(:metadata AS JSONB),
            :created_at
        )
        """
    )

    try:
        async with AsyncSessionLocal() as session:
            await session.execute(stmt, row)
            await session.commit()
    except Exception as exc:
        # Swallow — by design. Dual-write is best-effort; OTel remains the
        # real-time signal. Log enough to diagnose without leaking PII.
        logger.warning(
            "[cost-sink] insert failed (provider={}, source_module={}): {}",
            row.get("provider"),
            row.get("source_module"),
            exc,
        )


def _build_row(
    *,
    occurred_at: Optional[_dt.datetime],
    organization_id: Optional[str],
    user_id: Optional[str],
    service_type: ServiceType,
    provider: str,
    model: Optional[str],
    source_module: str,
    source_type: Optional[str],
    source_id: Optional[str],
    unit_primary_type: str,
    unit_primary_count: float,
    unit_secondary_type: Optional[str],
    unit_secondary_count: Optional[float],
    request_count: int,
    usd_amount: float,
    pricing_version: str,
    region: Optional[str],
    metadata: Optional[dict],
) -> Optional[dict[str, Any]]:
    """Validate inputs and build the INSERT row, or None to skip.

    Single source of truth for row construction so async callers
    (`record_cost_event`) and cross-thread callers (`schedule_from_thread`)
    can't drift. Returns None when the values would corrupt aggregates
    (NaN, infinity, negative) — caller silently skips.
    """
    if not _is_finite_nonneg(usd_amount):
        return None
    if not _is_finite_nonneg(unit_primary_count):
        return None

    when = occurred_at or _dt.datetime.now(_dt.timezone.utc)
    if when.tzinfo is None:
        when = when.replace(tzinfo=_dt.timezone.utc)

    metadata_json: Optional[str] = None
    if metadata is not None:
        try:
            import json as _json
            metadata_json = _json.dumps(metadata, default=str)
        except Exception:
            metadata_json = None

    return {
        "id": _generate_event_id(),
        "occurred_at": when,
        "organization_id": organization_id,
        "user_id": user_id,
        "service_type": service_type,
        "provider": provider,
        "model": model,
        "source_module": source_module,
        "source_type": source_type,
        "source_id": source_id,
        "unit_primary_type": unit_primary_type,
        "unit_primary_count": float(unit_primary_count),
        "unit_secondary_type": unit_secondary_type,
        "unit_secondary_count": (
            float(unit_secondary_count) if unit_secondary_count is not None else None
        ),
        "request_count": int(request_count),
        "usd_amount": float(usd_amount),
        "pricing_version": pricing_version,
        "region": region,
        "environment": _resolve_environment(),
        "metadata": metadata_json,
        "created_at": _dt.datetime.now(_dt.timezone.utc),
    }


async def record_cost_event(
    *,
    occurred_at: Optional[_dt.datetime] = None,
    organization_id: Optional[str] = None,
    user_id: Optional[str] = None,
    service_type: ServiceType,
    provider: str,
    model: Optional[str] = None,
    source_module: str,
    source_type: Optional[str] = None,
    source_id: Optional[str] = None,
    unit_primary_type: str,
    unit_primary_count: float,
    unit_secondary_type: Optional[str] = None,
    unit_secondary_count: Optional[float] = None,
    request_count: int = 1,
    usd_amount: float,
    pricing_version: str,
    region: Optional[str] = None,
    metadata: Optional[dict] = None,
) -> None:
    """Schedule a fire-and-forget Postgres insert from in-loop async code.

    Returns immediately; the insert runs as a background task on the
    current event loop. Use this from async request handlers, voice
    workers, etc. — anywhere that already has a running loop.

    Cross-thread callers (e.g. OTel SpanProcessor.on_end) MUST use
    `schedule_from_thread` instead — `loop.create_task` is not safe
    from threads other than the loop's own.
    """
    row = _build_row(
        occurred_at=occurred_at,
        organization_id=organization_id,
        user_id=user_id,
        service_type=service_type,
        provider=provider,
        model=model,
        source_module=source_module,
        source_type=source_type,
        source_id=source_id,
        unit_primary_type=unit_primary_type,
        unit_primary_count=unit_primary_count,
        unit_secondary_type=unit_secondary_type,
        unit_secondary_count=unit_secondary_count,
        request_count=request_count,
        usd_amount=usd_amount,
        pricing_version=pricing_version,
        region=region,
        metadata=metadata,
    )
    if row is None:
        return

    try:
        loop = asyncio.get_running_loop()
        task = loop.create_task(_insert_cost_event(row))
        _track_pending(task)
    except RuntimeError:
        logger.warning(
            "[cost-sink] no running event loop; skipping insert (provider={}, source_module={})",
            provider,
            source_module,
        )


# ── Shutdown flush ──────────────────────────────────────────────────────
# Voice sessions emit cost rows at session shutdown — exactly the moment
# the LiveKit worker / FastAPI process is also shutting down. Without an
# await, those scheduled tasks die un-flushed when the event loop tears
# down. We track in-flight tasks here and expose `flush_pending_cost_writes`
# for entrypoints to await before exiting.

import concurrent.futures as _futures

# In-loop scheduling produces asyncio.Task; cross-thread scheduling via
# run_coroutine_threadsafe produces concurrent.futures.Future. Track both
# so flush_pending_cost_writes can drain inserts regardless of origin.
_pending_cost_writes: set[asyncio.Task[None]] = set()
_pending_cross_thread: set[_futures.Future[None]] = set()


def _track_pending(task: asyncio.Task[None]) -> None:
    """Track an in-loop scheduled insert so shutdown can wait on it."""
    _pending_cost_writes.add(task)
    task.add_done_callback(_pending_cost_writes.discard)


def _track_cross_thread(future: _futures.Future[None]) -> None:
    """Track a cross-thread scheduled insert. Same role as `_track_pending`
    but for futures returned by `asyncio.run_coroutine_threadsafe`."""
    _pending_cross_thread.add(future)
    future.add_done_callback(_pending_cross_thread.discard)


# ── Cross-thread scheduling ─────────────────────────────────────────────
# OTel's BatchSpanProcessor invokes SpanProcessor.on_end from its exporter
# thread — NOT the asyncio loop's thread. loop.create_task() is only safe
# when called from the loop's own thread; the correct cross-thread API is
# asyncio.run_coroutine_threadsafe(coro, loop), which needs a stable loop
# reference.
#
# We get that reference via an explicit one-time call to
# `register_main_loop()` from a known in-loop context (FastAPI's startup
# hook, the LiveKit worker bootstrap, etc.). Explicit setup beats lazy
# capture: it removes a global write race and surfaces forgot-to-register
# bugs as clear "no main loop" warnings instead of silent data drops.

_main_loop: asyncio.AbstractEventLoop | None = None


def register_main_loop() -> None:
    """Capture the running asyncio loop for cross-thread scheduling.

    Call once from any async context that runs on the app's main loop —
    typically FastAPI's startup event or a worker's bootstrap.
    """
    global _main_loop
    _main_loop = asyncio.get_running_loop()


def schedule_from_thread(
    *,
    occurred_at: Optional[_dt.datetime] = None,
    organization_id: Optional[str] = None,
    user_id: Optional[str] = None,
    service_type: ServiceType,
    provider: str,
    model: Optional[str] = None,
    source_module: str,
    source_type: Optional[str] = None,
    source_id: Optional[str] = None,
    unit_primary_type: str,
    unit_primary_count: float,
    unit_secondary_type: Optional[str] = None,
    unit_secondary_count: Optional[float] = None,
    request_count: int = 1,
    usd_amount: float,
    pricing_version: str,
    region: Optional[str] = None,
    metadata: Optional[dict] = None,
) -> bool:
    """Sync fire-and-forget from non-loop threads (e.g. OTel exporter).

    Builds the row and hands it to the main loop via
    `asyncio.run_coroutine_threadsafe`. Returns False if no main loop
    has been registered yet — caller's invariant (the OTel histogram
    already recorded the cost) is preserved either way.
    """
    main = _main_loop
    if main is None or main.is_closed():
        return False

    row = _build_row(
        occurred_at=occurred_at,
        organization_id=organization_id,
        user_id=user_id,
        service_type=service_type,
        provider=provider,
        model=model,
        source_module=source_module,
        source_type=source_type,
        source_id=source_id,
        unit_primary_type=unit_primary_type,
        unit_primary_count=unit_primary_count,
        unit_secondary_type=unit_secondary_type,
        unit_secondary_count=unit_secondary_count,
        request_count=request_count,
        usd_amount=usd_amount,
        pricing_version=pricing_version,
        region=region,
        metadata=metadata,
    )
    if row is None:
        return False

    # run_coroutine_threadsafe returns a concurrent.futures.Future that
    # resolves when the coroutine completes on the main loop. Tracking
    # the future lets flush_pending_cost_writes drain cross-thread
    # inserts at shutdown — registering eagerly here (vs from inside
    # the coroutine) avoids a race where flush snapshots the pending
    # set before the scheduled coroutine has started executing.
    fut = asyncio.run_coroutine_threadsafe(_insert_cost_event(row), main)
    _track_cross_thread(fut)
    return True


async def flush_pending_cost_writes(timeout_seconds: float = 5.0) -> None:
    """Await all pending cost-sink inserts, with a hard timeout.

    Drains BOTH origin sets:
      - _pending_cost_writes:   asyncio.Task from in-loop record_cost_event
      - _pending_cross_thread:  concurrent.futures.Future from
                                schedule_from_thread (OTel exporter thread)

    Cross-thread Futures are bridged into asyncio via asyncio.wrap_future
    so a single gather can drain both. Without this, inserts scheduled
    via schedule_from_thread (LLMCostSpanProcessor.on_end) would silently
    die on container shutdown.

    Call from FastAPI lifespan shutdown, Celery worker_shutdown, and the
    LiveKit worker's add_shutdown_callback so a graceful SIGTERM gives
    in-flight writes a chance to flush. The timeout caps total shutdown
    delay if Postgres is unreachable — better to drop a few cost rows
    than to stall the whole container.
    """
    pending: list = list(_pending_cost_writes)
    pending.extend(asyncio.wrap_future(f) for f in list(_pending_cross_thread))
    if not pending:
        return
    try:
        await asyncio.wait_for(
            asyncio.gather(*pending, return_exceptions=True),
            timeout=timeout_seconds,
        )
    except asyncio.TimeoutError:
        logger.warning(
            "[cost-sink] flush timed out after {}s with {}+{} writes still pending",
            timeout_seconds,
            len(_pending_cost_writes),
            len(_pending_cross_thread),
        )
