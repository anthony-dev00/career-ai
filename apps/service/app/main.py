"""
Main module for the ThorneAI Backend API
"""

import os
import sys
from datetime import datetime, timezone
from typing import List, Optional
from urllib.parse import urlparse

from sqlalchemy import text
from app.database import async_engine

import dotenv
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

SERVICE_ROOT = Path(__file__).resolve().parents[1]
service_env_path = SERVICE_ROOT / ".env"
loaded_service_env = dotenv.load_dotenv(service_env_path)
loaded_default_env = dotenv.load_dotenv()

import sys

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from routes.cv import router as cv_router
from routes.speech import router as speech_router
from routes.voice import router as voice_router

# Import async database initialization
from app.database import init_db, close_db
from lib.common.logger import setup_logging
from lib.common.metrics import init_metrics
from lib.common.sentry import init_sentry
from lib.common.tracing import init_tracing
from loguru import logger

import asyncio
import time

from lib.common.cost_sink import register_main_loop
from livekit import api as lk_api
from app.celery_app import celery_app


# Process start (monotonic) for uptime field — consistent with Node's
# process.uptime() across services.
_PROCESS_STARTED_AT = time.monotonic()


def _uptime_seconds() -> float:
    return round(time.monotonic() - _PROCESS_STARTED_AT, 3)


def _public_detail(check: str, exc: Exception) -> str:
    """
    Sanitize an exception for inclusion in an unauthenticated health response.

    Dev/staging: include the raw message so engineers can diagnose locally.
    Production: emit a generic label ("timeout"/"unreachable"/"error") and
    let the full exception live in the structured server logs only.
    """
    raw = str(exc)
    logger.error(f"health check '{check}' failed", check=check, error=raw, exc_info=True)
    if os.getenv("ENV", os.getenv("NODE_ENV", "")).lower() not in ("production", "prod"):
        return raw
    lower = raw.lower()
    if "timeout" in lower or "timed out" in lower:
        return "timeout"
    if "refused" in lower or "unreachable" in lower or "name or service not known" in lower:
        return "unreachable"
    return "error"




setup_logging()
# Init OTel tracing BEFORE Sentry + FastAPI() so auto-instrumentations patch
# at import time. No-op when OTEL_EXPORTER_OTLP_ENDPOINT is unset.
init_tracing("service")
# Init OTel metrics so per-call LLM histograms (and any future meters) are
# exported. No-op when OTEL_EXPORTER_OTLP_ENDPOINT is unset.
init_metrics("service")
# Init Sentry before FastAPI() so the FastApiIntegration patches the framework.
init_sentry()

# Initialize FastAPI app
app = FastAPI(
    title="ThorneAI Backend API",
    description="Advanced CV Analysis and AI-powered career assistance platform",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

# FastAPIInstrumentor needs the app instance — wire it now. No-op if OTel
# isn't installed (dev environments without an OTLP endpoint).
try:
    from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

    FastAPIInstrumentor.instrument_app(app)
except Exception:
    pass


def _parse_origin(value: Optional[str]) -> Optional[str]:
    """Return scheme://host[:port] for a URL-like string."""

    if not value:
        return None

    value = value.strip().rstrip("/")
    if not value:
        return None

    parsed = urlparse(value)
    if parsed.scheme and parsed.netloc:
        return f"{parsed.scheme}://{parsed.netloc}"

    return value


def _load_allowed_origins() -> List[str]:
    """Resolve the list of CORS origins from env vars or sensible defaults."""

    env_origins = os.getenv("CORS_ALLOWED_ORIGINS")
    if env_origins:
        origins = [
            origin.strip().rstrip("/")
            for origin in env_origins.split(",")
            if origin.strip()
        ]
        return origins or ["http://localhost:3000"]

    possible_origins = {
        "http://localhost:3000",
        "https://localhost:3000",
    }

    for env_var in ("NEXTAUTH_URL", "NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_API_URL"):
        origin = _parse_origin(os.getenv(env_var))
        if origin:
            possible_origins.add(origin)

    return sorted(possible_origins)


allowed_origins = _load_allowed_origins()
logger.info("Configured CORS origins", origins=allowed_origins)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Database initialization events
@app.on_event("startup")
async def startup_event():
    """Validate database connectivity on startup"""
    try:
        await init_db()
        logger.info("Database connection verified")
    except Exception as e:
        logger.error("Database initialization failed", error=str(e))
        raise

    # Capture the main asyncio loop so the OTel cost processor (which
    # runs on the BatchSpanProcessor exporter thread) can fan inserts
    # back here via run_coroutine_threadsafe.
    register_main_loop()


@app.on_event("shutdown")
async def shutdown_event():
    """Clean up database connections on shutdown.

    Order matters: flush in-flight cost-sink writes BEFORE close_db, since
    those writes share the SQLAlchemy engine with everything else and we
    can't insert after the engine is disposed. 5s cap keeps shutdown
    snappy even if Postgres is unreachable.
    """
    try:
        from lib.common.cost_sink import flush_pending_cost_writes
        await flush_pending_cost_writes(timeout_seconds=5.0)
    except Exception as e:
        logger.error("Error flushing cost-sink writes on shutdown", error=str(e))

    try:
        await close_db()
        logger.info("Database connections closed")
    except Exception as e:
        logger.error("Error closing database connections", error=str(e))


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(
        "Unhandled exception",
        path=str(request.url.path),
        method=request.method,
        error=str(exc),
        exc_info=True,
    )
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
    )


# Include routers
app.include_router(cv_router)
app.include_router(speech_router)
app.include_router(voice_router)

# Log startup information
logger.info("ThorneAI Backend API starting up")
logger.debug("Dotenv load results", service_env_path=str(service_env_path), loaded_service_env=loaded_service_env, loaded_default_env=loaded_default_env)
logger.debug("Env presence at startup", LIVEKIT_URL=bool(os.getenv("LIVEKIT_URL")), LIVEKIT_API_KEY=bool(os.getenv("LIVEKIT_API_KEY")), LIVEKIT_API_SECRET=bool(os.getenv("LIVEKIT_API_SECRET")), REDIS_URL=bool(os.getenv("REDIS_URL")))


@app.get("/")
async def read_root():
    """
    Root endpoint for the API
    """
    return {
        "message": "ThorneAI Backend API",
    }


@app.get("/health/workers")
async def workers_health():
    """
    Celery worker liveness.

    Sends `inspect().ping()` over the broker. If no workers respond within
    the timeout, returns 503 — alert that the worker dyno crashed or got
    starved out of Redis. Cheap (single broadcast ping).
    """
    
    start = datetime.now(timezone.utc)
    try:
        # 2s broker round-trip cap. inspect.ping() blocks; off-load to a
        # worker thread so the FastAPI event loop keeps serving. Using
        # asyncio.to_thread (Py 3.9+) avoids the deprecated
        # asyncio.get_event_loop() shape.
        replies = await asyncio.wait_for(
            asyncio.to_thread(
                lambda: celery_app.control.inspect(timeout=1.5).ping(),
            ),
            timeout=2.5,
        )
        latency_ms = int((datetime.now(timezone.utc) - start).total_seconds() * 1000)
        worker_count = len(replies or {})
        healthy = worker_count > 0
        return JSONResponse(
            status_code=200 if healthy else 503,
            content={
                "status": "healthy" if healthy else "unhealthy",
                "service": "service:workers",
                "checks": {
                    "celery_workers": {
                        "status": "ok" if healthy else "error",
                        "count": worker_count,
                        "latencyMs": latency_ms,
                    },
                },
                "uptime": _uptime_seconds(),
                "timestamp": datetime.now(timezone.utc).isoformat(),
            },
        )
    except Exception as e:
        return JSONResponse(
            status_code=503,
            content={
                "status": "unhealthy",
                "service": "service:workers",
                "checks": {
                    "celery_workers": {
                        "status": "error",
                        "detail": _public_detail("celery_workers", e),
                    },
                },
                "uptime": _uptime_seconds(),
                "timestamp": datetime.now(timezone.utc).isoformat(),
            },
        )


@app.get("/health/livekit")
async def livekit_health():
    """
    Active LiveKit API probe.

    Lists rooms via the LiveKit Server SDK. Cheap call that proves both
    env config AND network reachability — caught by alerts faster than
    waiting for a user to fail to join a voice room.
    """
    checks: dict = {}
    overall_ok = True

    if not (
        os.getenv("LIVEKIT_URL")
        and os.getenv("LIVEKIT_API_KEY")
        and os.getenv("LIVEKIT_API_SECRET")
    ):
        return JSONResponse(
            status_code=503,
            content={
                "status": "unhealthy",
                "service": "service:livekit",
                "checks": {"livekit_config": {"status": "error", "detail": "env vars missing"}},
                "uptime": _uptime_seconds(),
                "timestamp": datetime.now(timezone.utc).isoformat(),
            },
        )

    start = datetime.now(timezone.utc)
    try:
        async with lk_api.LiveKitAPI(
            url=os.getenv("LIVEKIT_URL"),
            api_key=os.getenv("LIVEKIT_API_KEY"),
            api_secret=os.getenv("LIVEKIT_API_SECRET"),
        ) as lk:
            await lk.room.list_rooms(lk_api.ListRoomsRequest())
        latency_ms = int((datetime.now(timezone.utc) - start).total_seconds() * 1000)
        checks["livekit_api"] = {"status": "ok", "latencyMs": latency_ms}
    except Exception as e:
        overall_ok = False
        checks["livekit_api"] = {
            "status": "error",
            "detail": _public_detail("livekit_api", e),
            "latencyMs": int((datetime.now(timezone.utc) - start).total_seconds() * 1000),
        }

    return JSONResponse(
        status_code=200 if overall_ok else 503,
        content={
            "status": "healthy" if overall_ok else "unhealthy",
            "service": "service:livekit",
            "checks": checks,
            "uptime": _uptime_seconds(),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        },
    )


@app.get("/ready")
async def ready_check():
    """
    Readiness probe: process is up and FastAPI is serving traffic.
    No DB or external checks — used by load balancers and Better Stack
    uptime to detect "alive". Use /health for deeper dependency checks.
    """
    return {
        "status": "ready",
        "service": "service",
        "uptime": _uptime_seconds(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/health")
async def health_check():
    """
    Deep health check.

    Critical: Postgres reachable via the shared async engine. Failure → 503
    so load balancers shed traffic and Better Stack pages on-call.
    """

    checks: dict = {}
    overall_ok = True

    # DB ping
    db_start = datetime.now(timezone.utc)
    try:
        async with async_engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        checks["database"] = {
            "status": "ok",
            "latencyMs": int((datetime.now(timezone.utc) - db_start).total_seconds() * 1000),
        }
    except Exception as e:
        overall_ok = False
        checks["database"] = {
            "status": "error",
            "detail": _public_detail("database", e),
            "latencyMs": int((datetime.now(timezone.utc) - db_start).total_seconds() * 1000),
        }

    # LiveKit env presence (voice depends on it; degraded, not unhealthy)
    livekit_ok = bool(
        os.getenv("LIVEKIT_URL")
        and os.getenv("LIVEKIT_API_KEY")
        and os.getenv("LIVEKIT_API_SECRET")
    )
    checks["livekit"] = {"status": "ok" if livekit_ok else "error", "detail": None if livekit_ok else "env vars missing"}

    status_label = "healthy" if overall_ok and livekit_ok else ("degraded" if overall_ok else "unhealthy")
    payload = {
        "status": status_label,
        "service": "service",
        "checks": checks,
        "uptime": _uptime_seconds(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    return JSONResponse(status_code=200 if overall_ok else 503, content=payload)
