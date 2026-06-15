"""Helper to record voice-provider cost.

Mirror of llm-cost-processor logic but invoked explicitly (no SpanProcessor)
because voice usage is collected post-hoc from livekit-agents UsageCollector
/ metrics events, not via spans.

Emits a single histogram `voice.session.cost_usd` tagged with
`provider/tenant_id/user_id/pricing_version`. Sum together with
`llm.request.cost_usd` for total per-user/org infrastructure spend.
"""

from __future__ import annotations

import datetime as _dt
from typing import Optional

from loguru import logger
from opentelemetry import metrics

from .cost_sink import record_cost_event
from .source_modules import ServiceType
from .voice_pricing import VoiceProvider, compute_voice_cost_usd


def _service_type_for_provider(
    provider: VoiceProvider, primary_unit: str
) -> ServiceType:
    """Map (provider, billing-unit) → admin-dashboard service bucket.

    `openai` is dual-mode in the voice pipeline: chat-completions tokens
    inside a voice session bucket as "llm" so they roll up alongside the
    rest of LLM spend. Anything not token-billed under openai (none today,
    but Realtime audio-units would land here) goes to "voice".
    """
    if provider == "elevenlabs":
        return "tts"
    if provider == "elevenlabs_agent":
        return "voice"
    if provider == "deepgram":
        return "stt"
    if provider == "livekit":
        return "webrtc"
    if provider == "openai":
        return "llm" if primary_unit in {"input_tokens", "output_tokens"} else "voice"
    return "voice"

# Match the meter name used in `metrics.py` and `llm_cost_processor.py`
# so all Python-emitted cost metrics roll up under one source.
_meter = metrics.get_meter("thorneai.logger")

_voice_cost_usd = _meter.create_histogram(
    "voice.session.cost_usd",
    unit="USD",
    description=(
        "Per-voice-session infrastructure cost in USD, tagged by "
        "provider/tenant/user. Sum together with llm.request.cost_usd "
        "for total per-user/org spend."
    ),
)

_unknown_provider = _meter.create_counter(
    "voice.unknown_provider",
    description=(
        "Increments when a voice cost emit hits a provider/timestamp combo "
        "unknown to our pricing table — signal that pricing needs an entry."
    ),
)


async def record_voice_session_cost(
    *,
    provider: VoiceProvider,
    primary_units: float,
    secondary_units: Optional[float] = None,
    tenant_id: Optional[str] = None,
    user_id: Optional[str] = None,
    occurred_at: Optional[_dt.datetime] = None,
    source_module: Optional[str] = None,
    source_type: Optional[str] = None,
    source_id: Optional[str] = None,
    model: Optional[str] = None,
) -> None:
    """Emit voice.session.cost_usd for a single provider usage record.

    Pricing-version-tagged so retroactive audits can re-price. Skips silently
    when pricing isn't resolvable (counter increments). Zero-unit calls are
    no-ops to avoid noisy 0-USD samples in dashboards.

    Async to allow awaiting the fire-and-forget Postgres dual-write
    scheduling. The actual DB insert still runs as a background task so
    callers don't block on disk I/O.
    """
    if primary_units <= 0 and (secondary_units is None or secondary_units <= 0):
        return

    result = compute_voice_cost_usd(
        provider,
        primary_units=primary_units,
        secondary_units=secondary_units,
        at=occurred_at,
    )
    if result is None:
        _unknown_provider.add(1, {"provider": provider})
        return

    usd, price = result
    _voice_cost_usd.record(
        usd,
        {
            "provider": provider,
            "tenant_id": tenant_id or "unknown",
            "user_id": user_id or "system",
            "pricing_version": price.entry.effective_from,
            # SOURCE_MODULES enum is bounded — safe label cardinality.
            # Lets Better Stack break down voice spend by feature module
            # in real time without joining back to Postgres.
            "source_module": source_module or "unknown",
        },
    )

    # Dual-write to Postgres CostEvent ledger. Skip when the call site
    # didn't supply a source_module — the OTel histogram still went out
    # so real-time alerting is unaffected.
    if source_module is not None:
        try:
            primary_unit = price.entry.unit
            secondary_unit = price.entry.secondary_unit
            await record_cost_event(
                occurred_at=occurred_at,
                organization_id=tenant_id,
                user_id=user_id,
                service_type=_service_type_for_provider(provider, primary_unit),
                provider=provider,
                model=model,
                source_module=source_module,
                source_type=source_type,
                source_id=source_id,
                unit_primary_type=primary_unit,
                unit_primary_count=float(primary_units),
                unit_secondary_type=secondary_unit,
                unit_secondary_count=(
                    float(secondary_units)
                    if secondary_units is not None and secondary_unit is not None
                    else None
                ),
                request_count=1,
                usd_amount=float(usd),
                pricing_version=price.entry.effective_from,
            )
        except Exception:
            logger.exception(
                "record_voice_session_cost: cost-sink dual-write failed (provider={}, source_module={})",
                provider,
                source_module,
            )
