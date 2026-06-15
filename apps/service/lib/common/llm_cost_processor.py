"""SpanProcessor that records llm.request.cost_usd from gen_ai.* span attrs.

Python mirror of packages/logger/src/llm-cost-processor.ts.

Works for any source emitting OTel GenAI semconv:
    - The `with_llm_span` helper in lib.common.genai
    - Any future ai-sdk-style instrumentation that sets gen_ai.* attrs

Listens to on_end; reads gen_ai.usage.input_tokens / output_tokens /
request.model. Tenant id read from `thorneai.tenant_id`. If pricing can't
be resolved, records the unknown-model counter and skips.
"""

from __future__ import annotations

import datetime as _dt
from typing import Any

from opentelemetry import metrics
from opentelemetry.sdk.trace import ReadableSpan, SpanProcessor

from .cost_sink import schedule_from_thread
from .llm_pricing import compute_cost_usd

_meter = metrics.get_meter("thorneai.logger")

_llm_cost_usd = _meter.create_histogram(
    "llm.request.cost_usd",
    unit="USD",
    description="Per-request LLM cost in USD, tagged by provider/model/tenant/user.",
)

_unknown_model = _meter.create_counter(
    "llm.unknown_model",
    description="Increments when an LLM span has gen_ai.request.model unknown to our pricing table.",
)


def _attr(attrs: Any, key: str) -> Any:
    """ReadableSpan.attributes is a Mapping; defensive .get."""
    if attrs is None:
        return None
    try:
        return attrs.get(key)  # type: ignore[union-attr]
    except AttributeError:
        return None


class LLMCostSpanProcessor(SpanProcessor):
    def on_start(self, span, parent_context=None):  # noqa: D401 - SpanProcessor API
        return None

    def on_end(self, span: ReadableSpan) -> None:
        attrs = span.attributes
        model = _attr(attrs, "gen_ai.request.model")
        if not isinstance(model, str):
            return

        operation = _attr(attrs, "gen_ai.operation.name")
        is_embedding = operation == "embeddings"

        # Embedding calls only emit input_tokens (no completion side).
        # Treat missing output_tokens as 0 for embeddings; require both
        # for chat. Without this carve-out, every embedding span was
        # silently dropped from the OTel histogram and CostEvent ledger.
        input_tokens = _attr(attrs, "gen_ai.usage.input_tokens")
        output_tokens_attr = _attr(attrs, "gen_ai.usage.output_tokens")
        if not isinstance(input_tokens, (int, float)):
            return
        if not is_embedding and not isinstance(output_tokens_attr, (int, float)):
            return
        output_tokens = (
            int(output_tokens_attr) if isinstance(output_tokens_attr, (int, float)) else 0
        )

        tenant_id_raw = _attr(attrs, "thorneai.tenant_id")
        tenant_id = tenant_id_raw if isinstance(tenant_id_raw, str) and tenant_id_raw else "unknown"

        user_id_raw = _attr(attrs, "thorneai.user_id")
        user_id = user_id_raw if isinstance(user_id_raw, str) and user_id_raw else "system"

        # span.end_time is nanoseconds since epoch.
        try:
            end_time_ns = int(span.end_time or 0)
        except (TypeError, ValueError):
            end_time_ns = 0
        if end_time_ns > 0:
            occurred_at = _dt.datetime.fromtimestamp(
                end_time_ns / 1_000_000_000, tz=_dt.timezone.utc
            )
        else:
            occurred_at = _dt.datetime.now(_dt.timezone.utc)

        result = compute_cost_usd(model, int(input_tokens), output_tokens, occurred_at)
        if result is None:
            _unknown_model.add(1, {"model": model})
            return

        source_module_raw = _attr(attrs, "thorneai.source_module")
        source_module = (
            source_module_raw if isinstance(source_module_raw, str) and source_module_raw else "unknown"
        )

        _llm_cost_usd.record(
            result.usd,
            {
                "provider": result.price.provider,
                "model": model,
                "tenant_id": tenant_id,
                "user_id": user_id,
                "pricing_version": result.price.entry.effective_from,
                "source_module": source_module,
            },
        )

        # Dual-write to the long-retention CostEvent ledger (Postgres).
        # Mirrors the Node LLMCostSpanProcessor behaviour. Required so
        # any future Python OTel auto-instrumentation that emits gen_ai
        # spans without going through with_llm_span still lands in PG.
        source_type_raw = _attr(attrs, "thorneai.source_type")
        source_type = source_type_raw if isinstance(source_type_raw, str) else None
        source_id_raw = _attr(attrs, "thorneai.source_id")
        source_id = source_id_raw if isinstance(source_id_raw, str) else None

        # on_end runs on OTel's exporter thread, not the asyncio loop's
        # thread. schedule_from_thread() handles the cross-thread hand-off
        # via run_coroutine_threadsafe under the hood. No-op when no main
        # loop has been registered yet (with_llm_span covers all current
        # call sites; this path matters for hypothetical future auto-instr).
        schedule_from_thread(
            occurred_at=occurred_at,
            organization_id=None if tenant_id == "unknown" else tenant_id,
            user_id=None if user_id == "system" else user_id,
            service_type="embedding" if is_embedding else "llm",
            provider=result.price.provider,
            model=model,
            source_module=source_module,
            source_type=source_type,
            source_id=source_id,
            unit_primary_type="input_tokens",
            unit_primary_count=float(input_tokens),
            unit_secondary_type=None if is_embedding else "output_tokens",
            unit_secondary_count=None if is_embedding else float(output_tokens),
            request_count=1,
            usd_amount=result.usd,
            pricing_version=result.price.entry.effective_from,
        )

    def shutdown(self) -> None:
        return None

    def force_flush(self, timeout_millis: int = 30000) -> bool:
        return True
