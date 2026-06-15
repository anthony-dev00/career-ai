"""Service-side OTel meter + per-call LLM histograms.

Mirrors the metric names defined in packages/logger/src/genai.ts so the
Node and Python services emit a unified set of LLM observability metrics:

  - llm.request.duration  (ms)
  - llm.request.tokens.input  (count)
  - llm.request.tokens.output (count)

Cost is NOT recorded here — the LLMCostSpanProcessor reads gen_ai.* span
attributes on span end and records llm.request.cost_usd automatically.
Voice-session cost (voice.session.cost_usd) is similarly emitted from
lib.common.voice_costs.record_voice_session_cost, invoked by the LiveKit
worker entrypoint at session shutdown.

A MeterProvider is wired iff OTEL_EXPORTER_OTLP_ENDPOINT is set; otherwise
the noop meter from opentelemetry-api is used and metric calls become
zero-cost. init_metrics() is idempotent.
"""

from __future__ import annotations

import os
from typing import Optional

from opentelemetry import metrics

_provider = None  # module-level singleton


def init_metrics(service_name: str) -> Optional[object]:
    """Initialize the global MeterProvider + OTLP HTTP metric exporter.

    Returns the MeterProvider when configured, else None. Idempotent.
    """
    global _provider
    if _provider is not None:
        return _provider
    if not os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT"):
        return None

    try:
        from opentelemetry.sdk.metrics import MeterProvider
        from opentelemetry.sdk.metrics.export import PeriodicExportingMetricReader
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.exporter.otlp.proto.http.metric_exporter import (
            OTLPMetricExporter,
        )
    except Exception:
        return None

    resource = Resource.create(
        {
            "service.name": service_name,
            "deployment.environment.name": os.getenv("NODE_ENV")
            or os.getenv("ENVIRONMENT")
            or "development",
            "service.namespace": "thorneai",
        }
    )

    reader = PeriodicExportingMetricReader(OTLPMetricExporter())
    provider = MeterProvider(resource=resource, metric_readers=[reader])
    metrics.set_meter_provider(provider)

    _provider = provider
    return provider


# Meter name matches the Node-side `@thorneai/logger` for consistent
# attribution in the metrics backend.
_meter = metrics.get_meter("thorneai.logger")

llm_request_duration = _meter.create_histogram(
    "llm.request.duration",
    unit="ms",
    description="LLM API call duration in milliseconds.",
)

llm_input_tokens = _meter.create_histogram(
    "llm.request.tokens.input",
    unit="1",
    description="LLM input tokens, tagged by provider/model/tenant.",
)

llm_output_tokens = _meter.create_histogram(
    "llm.request.tokens.output",
    unit="1",
    description="LLM output tokens, tagged by provider/model/tenant.",
)
