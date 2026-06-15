"""OpenTelemetry tracing init for the Python service.

No-op when OTEL_EXPORTER_OTLP_ENDPOINT is unset. Idempotent.

Must be called BEFORE any instrumented module is imported (FastAPI, Celery,
asyncpg, httpx, redis, aiohttp) — auto-instrumentations patch at import
time. See app/main.py and workers/main.py for the wiring.
"""

from __future__ import annotations

import os
from typing import Optional

_provider = None  # module-level singleton


def init_tracing(service_name: str) -> Optional[object]:
    """Initialize the global TracerProvider + OTLP HTTP exporter.

    Returns the TracerProvider when configured, or None when the OTLP
    endpoint env var is unset. Subsequent calls return the existing provider.
    """
    global _provider
    if _provider is not None:
        return _provider
    if not os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT"):
        return None

    # Imports are local so the module loads even when OTel deps aren't
    # installed in dev environments without the OTLP endpoint set.
    from opentelemetry import trace
    from opentelemetry.sdk.resources import Resource
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import BatchSpanProcessor
    from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter

    from .llm_cost_processor import LLMCostSpanProcessor

    resource = Resource.create(
        {
            "service.name": service_name,
            "deployment.environment.name": os.getenv("NODE_ENV")
            or os.getenv("ENVIRONMENT")
            or "development",
            "service.namespace": "thorneai",
        }
    )

    provider = TracerProvider(resource=resource)
    provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
    # LLMCostSpanProcessor reads gen_ai.* semconv attrs from any span and
    # records llm.request.cost_usd. Mirror of the Node-side wiring.
    provider.add_span_processor(LLMCostSpanProcessor())
    trace.set_tracer_provider(provider)

    # Activate auto-instrumentations. Each is wrapped in try/except so a
    # missing optional contrib package can't take down startup. FastAPI is
    # NOT instrumented here — it requires the app instance and is wired in
    # app/main.py via FastAPIInstrumentor.instrument_app(app).
    _safe_instrument_celery()
    _safe_instrument_asyncpg()
    _safe_instrument_redis()
    _safe_instrument_httpx()
    _safe_instrument_aiohttp_client()
    _safe_instrument_logging()

    _provider = provider
    return provider


def _safe_instrument_celery() -> None:
    try:
        from opentelemetry.instrumentation.celery import CeleryInstrumentor

        CeleryInstrumentor().instrument()
    except Exception:
        pass


def _safe_instrument_asyncpg() -> None:
    try:
        from opentelemetry.instrumentation.asyncpg import AsyncPGInstrumentor

        AsyncPGInstrumentor().instrument()
    except Exception:
        pass


def _safe_instrument_redis() -> None:
    try:
        from opentelemetry.instrumentation.redis import RedisInstrumentor

        RedisInstrumentor().instrument()
    except Exception:
        pass


def _safe_instrument_httpx() -> None:
    try:
        from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor

        HTTPXClientInstrumentor().instrument()
    except Exception:
        pass


def _safe_instrument_aiohttp_client() -> None:
    try:
        from opentelemetry.instrumentation.aiohttp_client import (
            AioHttpClientInstrumentor,
        )

        AioHttpClientInstrumentor().instrument()
    except Exception:
        pass


def _safe_instrument_logging() -> None:
    try:
        from opentelemetry.instrumentation.logging import LoggingInstrumentor

        # set_logging_format=False — we keep loguru's format; we only need
        # trace_id / span_id injected as record attributes.
        LoggingInstrumentor().instrument(set_logging_format=False)
    except Exception:
        pass
