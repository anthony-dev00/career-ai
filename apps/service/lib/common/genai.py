"""GenAI span helper — Python equivalent of packages/logger/src/genai.ts.

Wrap an LLM call in an OTel span emitting GenAI semantic-convention
attributes. The LLMCostSpanProcessor (registered in lib.common.tracing)
reads these attributes on span end and records llm.request.cost_usd —
no per-call cost code required.

Usage (async context manager):

    from lib.common.genai import with_llm_span

    async with with_llm_span(
        system="openai",
        model="gpt-5",
        operation="chat",
        tenant_id=org_id,
        prompt_template="cv-experience-v2",
    ) as result:
        response = await openai.chat.completions.create(model="gpt-5", messages=...)
        result["input_tokens"] = response.usage.prompt_tokens
        result["output_tokens"] = response.usage.completion_tokens
        result["finish_reason"] = response.choices[0].finish_reason

Errors raised inside the `async with` block are recorded on the span via
record_exception() and re-raised unchanged. Token counts and cost metrics
are emitted only when the caller populates the result dict.
"""

from __future__ import annotations

import time
from contextlib import asynccontextmanager
from typing import AsyncIterator, Literal, Optional, TypedDict

from .metrics import llm_input_tokens, llm_output_tokens, llm_request_duration

LLMSystem = Literal["openai", "anthropic", "google", "fal"]
LLMOperation = Literal["chat", "embeddings", "text_completion", "image_generation"]


class LLMResult(TypedDict, total=False):
    input_tokens: int
    output_tokens: int
    # Provider-specific finish reason (`stop`, `length`, `content_filter`, etc.).
    finish_reason: str


@asynccontextmanager
async def with_llm_span(
    *,
    system: LLMSystem,
    model: str,
    operation: LLMOperation,
    tenant_id: Optional[str] = None,
    user_id: Optional[str] = None,
    prompt_template: Optional[str] = None,
    temperature: Optional[float] = None,
    max_tokens: Optional[int] = None,
    source_module: Optional[str] = None,
    source_type: Optional[str] = None,
    source_id: Optional[str] = None,
) -> AsyncIterator[dict]:
    """Yield a mutable dict the caller populates after the LLM call.

    Sets gen_ai.* semconv attrs on the active span. On exit, propagates
    usage to span attrs and per-call histograms. Records exceptions on
    the span and re-raises.
    """
    # Local import keeps this module loadable when OTel deps aren't
    # installed (rare CI paths). The opentelemetry-api package is a
    # required runtime dep, so the import normally succeeds.
    from opentelemetry import trace
    from opentelemetry.trace import Status, StatusCode

    tracer = trace.get_tracer("thorneai.genai")
    with tracer.start_as_current_span(f"{system} {operation}") as span:
        span.set_attribute("gen_ai.system", system)
        span.set_attribute("gen_ai.request.model", model)
        span.set_attribute("gen_ai.operation.name", operation)
        if temperature is not None:
            span.set_attribute("gen_ai.request.temperature", float(temperature))
        if max_tokens is not None:
            span.set_attribute("gen_ai.request.max_tokens", int(max_tokens))
        if tenant_id:
            span.set_attribute("thorneai.tenant_id", tenant_id)
        if user_id:
            span.set_attribute("thorneai.user_id", user_id)
        if prompt_template:
            span.set_attribute("thorneai.prompt_template", prompt_template)
        # Mirror the Node `applyRequestAttributes` (packages/logger/src/genai.ts):
        # source_module / source_type / source_id must land on the span itself,
        # not just on the dual-write Postgres row. Span-level queries in Better
        # Stack ("show all spans for work_sim.voice.openai_chat") rely on this,
        # and any future Python LLMCostSpanProcessor that grows dual-write
        # capability will read source_module straight off the span.
        if source_module:
            span.set_attribute("thorneai.source_module", source_module)
        if source_type:
            span.set_attribute("thorneai.source_type", source_type)
        if source_id:
            span.set_attribute("thorneai.source_id", source_id)

        result: dict = {}
        start_ns = time.perf_counter_ns()
        try:
            yield result

            duration_ms = (time.perf_counter_ns() - start_ns) / 1_000_000.0
            tag_base = {
                "provider": system,
                "model": model,
                "tenant_id": tenant_id or "unknown",
                "user_id": user_id or "system",
            }

            input_tokens = result.get("input_tokens")
            if isinstance(input_tokens, (int, float)):
                span.set_attribute("gen_ai.usage.input_tokens", int(input_tokens))
                llm_input_tokens.record(int(input_tokens), tag_base)

            output_tokens = result.get("output_tokens")
            if isinstance(output_tokens, (int, float)):
                span.set_attribute("gen_ai.usage.output_tokens", int(output_tokens))
                llm_output_tokens.record(int(output_tokens), tag_base)

            finish_reason = result.get("finish_reason")
            if isinstance(finish_reason, str) and finish_reason:
                span.set_attribute("gen_ai.response.finish_reasons", [finish_reason])

            llm_request_duration.record(
                duration_ms,
                {"provider": system, "model": model, "operation": operation},
            )

            # CostEvent dual-write happens in LLMCostSpanProcessor.on_end —
            # it reads gen_ai.* + thorneai.* attrs straight off the span
            # and schedules the Postgres insert via schedule_from_thread.
            # Doing it again here would double every row in cost_events
            # and double every cost figure in dashboards. Mirrors the
            # Node helper (packages/logger/src/genai.ts), which also
            # delegates to its LLMCostSpanProcessor.

            span.set_status(Status(StatusCode.OK))
        except Exception as exc:
            span.record_exception(exc)
            span.set_status(Status(StatusCode.ERROR))
            raise
