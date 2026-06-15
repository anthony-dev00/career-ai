import type { ReadableSpan, SpanProcessor } from "@opentelemetry/sdk-trace-base";
import { metrics } from "@opentelemetry/api";
import { computeCostUsd } from "./llm-pricing.js";
import { emitCostEvent } from "./cost-sink-hook.js";

const meter = metrics.getMeter("@thorneai/logger");

const llmCostUsd = meter.createHistogram("llm.request.cost_usd", {
  unit: "USD",
  description: "Per-request LLM cost in USD, tagged by provider/model/tenant/user.",
});

/**
 * SpanProcessor that records llm.request.cost_usd whenever a finished span
 * has gen_ai.* attributes set.
 *
 * Works for any source that emits OTel GenAI semconv:
 *   - Mastra agents (via withLLMSpan outer wrap)
 *   - ai-sdk generateText/generateObject with experimental_telemetry enabled
 *   - withLLMSpan / withStreamingLLMSpan helpers
 *
 * Listens to onEnd; reads gen_ai.usage.input_tokens, output_tokens, request.model.
 * Tenant id and user id read from `thorneai.tenant_id` / `thorneai.user_id`
 * first, falling back to ai-sdk's `ai.telemetry.metadata.tenant_id` /
 * `ai.telemetry.metadata.user_id` and `mastra.*` legacy variants.
 * If pricing can't be resolved, silently skips (counter recorded for observability).
 */
const unknownModel = meter.createCounter("llm.unknown_model", {
  description: "Increments when an LLM span has gen_ai.request.model unknown to our pricing table.",
});

function readStringAttr(attrs: ReadableSpan["attributes"], ...keys: string[]): string | null {
  for (const k of keys) {
    const v = attrs[k];
    if (typeof v === "string" && v.length > 0) return v;
  }
  return null;
}

export class LLMCostSpanProcessor implements SpanProcessor {
  onStart(): void {}

  onEnd(span: ReadableSpan): void {
    const attrs = span.attributes;
    const model = attrs["gen_ai.request.model"];
    if (typeof model !== "string") return;

    const operation = readStringAttr(attrs, "gen_ai.operation.name");
    const isEmbedding = operation === "embeddings";

    // Embedding calls only emit input_tokens (no completion side). Treat
    // missing output_tokens as 0 for embeddings; require both for chat.
    // Without this carve-out, every embedding span was silently dropped
    // from both the OTel histogram and the CostEvent ledger.
    const inputTokens = attrs["gen_ai.usage.input_tokens"];
    const outputTokensAttr = attrs["gen_ai.usage.output_tokens"];
    if (typeof inputTokens !== "number") return;
    if (!isEmbedding && typeof outputTokensAttr !== "number") return;
    const outputTokens =
      typeof outputTokensAttr === "number" ? outputTokensAttr : 0;

    const tenantId =
      readStringAttr(
        attrs,
        "thorneai.tenant_id",
        "ai.telemetry.metadata.tenant_id",
        "mastra.tenant_id",
      ) ?? "unknown";

    const userId =
      readStringAttr(
        attrs,
        "thorneai.user_id",
        "ai.telemetry.metadata.user_id",
        "mastra.user_id",
      ) ?? "system";

    // Convert OTel hrTime [seconds, nanos] to Date.
    const occurredAt = new Date(span.endTime[0] * 1000 + Math.floor(span.endTime[1] / 1_000_000));

    const result = computeCostUsd(model, inputTokens, outputTokens, occurredAt);
    if (!result) {
      unknownModel.add(1, { model });
      return;
    }

    const sourceModule =
      readStringAttr(attrs, "thorneai.source_module") ?? "unknown";

    llmCostUsd.record(result.usd, {
      provider: result.price.provider,
      model,
      tenant_id: tenantId,
      user_id: userId,
      pricing_version: result.price.entry.effectiveFrom,
      source_module: sourceModule,
    });

    // Dual-write to the long-retention CostEvent ledger (Postgres). Hook
    // is a no-op until @thorneai/cost-sink registers via attachCostSink.
    const sourceType = readStringAttr(attrs, "thorneai.source_type");
    const sourceId = readStringAttr(attrs, "thorneai.source_id");
    const finishReasonsAttr = attrs["gen_ai.response.finish_reasons"];
    const finishReason = Array.isArray(finishReasonsAttr)
      ? finishReasonsAttr[0]
      : undefined;
    const serviceType = isEmbedding ? "embedding" : "llm";

    emitCostEvent({
      occurredAt,
      organizationId: tenantId === "unknown" ? null : tenantId,
      userId: userId === "system" ? null : userId,
      serviceType,
      provider: result.price.provider,
      model,
      sourceModule,
      sourceType: sourceType ?? null,
      sourceId: sourceId ?? null,
      unitPrimaryType: "input_tokens",
      unitPrimaryCount: inputTokens,
      // Embeddings: omit secondary axis entirely (output_tokens is 0 by
      // construction). Chat: write the real output token count.
      unitSecondaryType: isEmbedding ? null : "output_tokens",
      unitSecondaryCount: isEmbedding ? null : outputTokens,
      requestCount: 1,
      usdAmount: result.usd,
      pricingVersion: result.price.entry.effectiveFrom,
      metadata: typeof finishReason === "string"
        ? { finish_reason: finishReason }
        : null,
    });
  }

  shutdown() {
    return Promise.resolve();
  }
  forceFlush() {
    return Promise.resolve();
  }
}
