import { trace, SpanStatusCode, metrics, type Span } from "@opentelemetry/api";

const tracer = trace.getTracer("@thorneai/genai");
const meter = metrics.getMeter("@thorneai/logger");

// Per-call duration / token histograms. Cost is tagged automatically by
// LLMCostSpanProcessor (in createTracer.ts) reading the gen_ai.usage.*
// attributes set on the span here.
const llmRequestDuration = meter.createHistogram("llm.request.duration", {
  unit: "ms",
  description: "LLM API call duration in milliseconds.",
});
const llmInputTokens = meter.createHistogram("llm.request.tokens.input", {
  unit: "1",
  description: "LLM input tokens, tagged by provider/model/tenant.",
});
const llmOutputTokens = meter.createHistogram("llm.request.tokens.output", {
  unit: "1",
  description: "LLM output tokens, tagged by provider/model/tenant.",
});

/** OTel GenAI semconv `gen_ai.system` value. */
export type LLMSystem = "openai" | "anthropic" | "google" | "fal";

/** OTel GenAI semconv `gen_ai.operation.name` value. */
export type LLMOperation =
  | "chat"
  | "embeddings"
  | "text_completion"
  | "image_generation";

export interface LLMSpanOptions {
  system: LLMSystem;
  /** Provider-specific model id, e.g. `gpt-5`, `claude-sonnet-4-6`. */
  model: string;
  operation: LLMOperation;
  /** Organization id for per-tenant cost attribution. Pass "unknown" if not in a tenant context. */
  tenantId?: string;
  /**
   * End-user id for per-user cost attribution. Required by accountants for
   * MRR / profit-margin computations. Pass undefined for system-initiated
   * (batch / cron) calls; the cost processor records those under user_id="system".
   */
  userId?: string;
  /** Stable identifier for the prompt template — enables "which prompt is most expensive" queries. */
  promptTemplate?: string;
  /**
   * Granular feature taxonomy slug (e.g. `interview.scoring`, `work_sim.scene.choice.llm`).
   * Drives the admin dashboard's per-module cost breakdown. Use slugs
   * from `@thorneai/cost-sink` SOURCE_MODULES so dashboards stay exhaustive.
   */
  sourceModule?: string;
  /** DB entity that triggered the call (interview_session, simulation_session, ...). */
  sourceType?: string;
  /** DB id of the source entity. */
  sourceId?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface LLMResult {
  inputTokens?: number;
  outputTokens?: number;
  /** Provider-specific finish reason (`stop`, `length`, `content_filter`, etc.). */
  finishReason?: string;
  /**
   * Override `gen_ai.request.model` post-call when the model is decided
   * dynamically (e.g. Mastra agents whose model is resolved server-side).
   * Bare model id only — strip provider prefixes like `openai/` so the
   * value matches the pricing-table key.
   */
  model?: string;
}

/**
 * Wrap an LLM call in an OTel span emitting GenAI semantic-convention
 * attributes. The LLMCostSpanProcessor (registered in createTracer.ts) reads
 * these attributes on span end and records llm.request.cost_usd automatically —
 * no per-call cost code required.
 *
 * Use for direct OpenAI/Anthropic SDK calls (Path C). Calls made through
 * Mastra agents or ai-sdk's generateText/generateObject with
 * experimental_telemetry enabled are already covered (Paths A and B) and
 * should NOT be wrapped — that would produce duplicate spans.
 *
 * Errors are recorded on the span and re-thrown unchanged.
 *
 * @example
 *   const result = await withLLMSpan(
 *     { system: "openai", model: "gpt-5", operation: "chat", tenantId, promptTemplate: "cv-experience-v2" },
 *     async () => {
 *       const r = await openai.chat.completions.create({ model: "gpt-5", messages });
 *       return {
 *         content: r.choices[0]?.message.content,
 *         inputTokens: r.usage?.prompt_tokens,
 *         outputTokens: r.usage?.completion_tokens,
 *         finishReason: r.choices[0]?.finish_reason,
 *       };
 *     },
 *   );
 */
export async function withLLMSpan<T extends LLMResult>(
  opts: LLMSpanOptions,
  fn: () => Promise<T>,
): Promise<T> {
  return tracer.startActiveSpan(`${opts.system} ${opts.operation}`, async (span: Span) => {
    applyRequestAttributes(span, opts);

    const start = Date.now();
    try {
      const result = await fn();
      const duration = Date.now() - start;

      applyUsageAttributes(span, opts, {
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        finishReason: result.finishReason,
        model: result.model,
      });

      llmRequestDuration.record(duration, {
        provider: opts.system,
        model: opts.model,
        operation: opts.operation,
      });

      span.setStatus({ code: SpanStatusCode.OK });
      return result;
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw err;
    } finally {
      span.end();
    }
  });
}

/**
 * Handle passed to `withStreamingLLMSpan` callbacks. Call `setUsage` from
 * inside the stream-completion path (e.g. after `await stream.finalResponse()`)
 * to record token-usage attributes on the span before it ends.
 *
 * `setUsage` may be called multiple times — later calls overwrite earlier
 * values. If never called, no usage attributes are recorded (cost will not be
 * computed for this call) but the span still records duration and status.
 */
export interface LLMStreamSpan {
  setUsage(usage: LLMResult): void;
}

/**
 * Streaming-friendly variant of `withLLMSpan`. Use for SDK calls where token
 * usage is only known after the stream finishes (e.g.
 * `openai.responses.stream(...)` whose `response.completed` event carries
 * `response.usage`).
 *
 * The helper does NOT touch the stream itself — the caller iterates and
 * forwards events to its consumer as usual. When usage is known (typically
 * after `await stream.finalResponse()`), call `span.setUsage({...})`. The span
 * ends when the callback's promise resolves.
 *
 * Errors are recorded on the span and re-thrown unchanged. If the callback
 * throws, the span is marked errored regardless of whether `setUsage` was
 * called.
 *
 * @example
 *   const data = await withStreamingLLMSpan(
 *     { system: "openai", model: "gpt-5", operation: "chat", tenantId, promptTemplate: "speech.transcript.script" },
 *     async (span) => {
 *       const stream = openai.responses.stream({...});
 *       for await (const event of stream) { ... }
 *       const final = await stream.finalResponse();
 *       span.setUsage({
 *         inputTokens: final.usage?.input_tokens,
 *         outputTokens: final.usage?.output_tokens,
 *         model: final.model,
 *       });
 *       return final;
 *     },
 *   );
 */
export async function withStreamingLLMSpan<T>(
  opts: LLMSpanOptions,
  fn: (span: LLMStreamSpan) => Promise<T>,
): Promise<T> {
  return tracer.startActiveSpan(`${opts.system} ${opts.operation}`, async (span: Span) => {
    applyRequestAttributes(span, opts);

    let pendingUsage: LLMResult | null = null;
    const handle: LLMStreamSpan = {
      setUsage(usage) {
        pendingUsage = usage;
      },
    };

    const start = Date.now();
    try {
      const result = await fn(handle);
      const duration = Date.now() - start;

      if (pendingUsage) {
        applyUsageAttributes(span, opts, pendingUsage);
      }

      llmRequestDuration.record(duration, {
        provider: opts.system,
        model: opts.model,
        operation: opts.operation,
      });

      span.setStatus({ code: SpanStatusCode.OK });
      return result;
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw err;
    } finally {
      span.end();
    }
  });
}

function applyRequestAttributes(span: Span, opts: LLMSpanOptions) {
  span.setAttributes({
    "gen_ai.system": opts.system,
    "gen_ai.request.model": opts.model,
    "gen_ai.operation.name": opts.operation,
    ...(opts.temperature !== undefined && { "gen_ai.request.temperature": opts.temperature }),
    ...(opts.maxTokens !== undefined && { "gen_ai.request.max_tokens": opts.maxTokens }),
    ...(opts.tenantId && { "thorneai.tenant_id": opts.tenantId }),
    ...(opts.userId && { "thorneai.user_id": opts.userId }),
    ...(opts.promptTemplate && { "thorneai.prompt_template": opts.promptTemplate }),
    ...(opts.sourceModule && { "thorneai.source_module": opts.sourceModule }),
    ...(opts.sourceType && { "thorneai.source_type": opts.sourceType }),
    ...(opts.sourceId && { "thorneai.source_id": opts.sourceId }),
  });
}

function applyUsageAttributes(span: Span, opts: LLMSpanOptions, usage: LLMResult) {
  const tagBase = {
    provider: opts.system,
    model: opts.model,
    tenant_id: opts.tenantId ?? "unknown",
    user_id: opts.userId ?? "system",
  };

  if (typeof usage.model === "string" && usage.model.length > 0) {
    // Override pre-call model when dynamic resolution surfaced a different
    // value. Updates both span attribute and metric tag so cost lookup
    // and dashboards see the resolved model.
    span.setAttribute("gen_ai.request.model", usage.model);
    tagBase.model = usage.model;
  }

  if (typeof usage.inputTokens === "number") {
    span.setAttribute("gen_ai.usage.input_tokens", usage.inputTokens);
    llmInputTokens.record(usage.inputTokens, tagBase);
  }
  if (typeof usage.outputTokens === "number") {
    span.setAttribute("gen_ai.usage.output_tokens", usage.outputTokens);
    llmOutputTokens.record(usage.outputTokens, tagBase);
  }
  if (usage.finishReason) {
    span.setAttribute("gen_ai.response.finish_reasons", [usage.finishReason]);
  }
}
