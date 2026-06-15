/**
 * Voice-provider cost recorder (Node mirror of apps/service/lib/common/voice_costs.py).
 *
 * Voice usage isn't span-shaped (no gen_ai semconv equivalent), so we emit
 * `voice.session.cost_usd` directly via this helper rather than via a
 * SpanProcessor. Tagged identically to llm.request.cost_usd so accountants
 * sum both metrics for total per-user / per-org spend:
 *
 *   total = SUM(llm.request.cost_usd) + SUM(voice.session.cost_usd)
 *
 * Today this helper is invoked from:
 *   - apps/web/src/app/api/interview/elevenlabs/end-session/route.ts
 *     (per-session emission when the ElevenLabs Agents conversation ends)
 *
 * For LiveKit-based work-sim voice sessions, the Python equivalent
 * (apps/service/lib/common/voice_costs.py) emits at LiveKit worker
 * shutdown. Both write the same metric name + tag set.
 */

import { metrics } from "@opentelemetry/api";

import {
  computeVoiceCostUsd,
  type VoiceProvider,
  type VoiceUnit,
} from "./voice-pricing.js";
import { emitCostEvent, type LoggerCostEvent } from "./cost-sink-hook.js";

const meter = metrics.getMeter("@thorneai/logger");

const voiceCostUsd = meter.createHistogram("voice.session.cost_usd", {
  unit: "USD",
  description:
    "Per-voice-session infrastructure cost in USD, tagged by " +
    "provider/tenant/user. Sum together with llm.request.cost_usd " +
    "for total per-user/org spend.",
});

const unknownVoiceProvider = meter.createCounter("voice.unknown_provider", {
  description:
    "Increments when a voice cost emit hits a provider unknown to our pricing.",
});

export interface RecordVoiceSessionCostOptions {
  provider: VoiceProvider;
  /** Primary billing unit count (chars / seconds / minutes / tokens). */
  primaryUnits: number;
  /** Secondary unit count for two-axis billing (e.g. output tokens). */
  secondaryUnits?: number;
  /** Organization id for per-tenant cost attribution. */
  tenantId?: string | null;
  /** End-user id for per-user cost attribution. */
  userId?: string | null;
  /** Defaults to now; pass an explicit date for retroactive emission. */
  occurredAt?: Date;
  /** Granular taxonomy slug — drives admin dashboard's per-module rollup. */
  sourceModule?: string;
  /** DB entity type that triggered the cost (interview_session, simulation_session, ...). */
  sourceType?: string | null;
  sourceId?: string | null;
  /** Provider model identifier where applicable (`eleven-multilingual-v2`, `nova-3`, `gpt-5`, ...). */
  model?: string | null;
  metadata?: Record<string, unknown> | null;
}

/** Map a voice provider/unit pair to the CostEvent service_type bucket. */
function voiceServiceType(
  provider: VoiceProvider,
  unit: VoiceUnit,
): LoggerCostEvent["serviceType"] {
  if (provider === "elevenlabs") return "tts";
  if (provider === "elevenlabs_agent") return "voice";
  if (provider === "deepgram") return "stt";
  if (provider === "livekit") return "webrtc";
  if (provider === "openai") {
    return unit === "input_tokens" || unit === "output_tokens" ? "llm" : "voice";
  }
  return "voice";
}

/**
 * Emit `voice.session.cost_usd` for a single provider usage record.
 *
 * Pricing is resolved at `occurredAt` and tagged with `pricing_version` so
 * retroactive audits can re-price. Skips silently when pricing isn't
 * resolvable (the unknown_provider counter increments).
 *
 * Usage example (interview end-session):
 *
 *   recordVoiceSessionCost({
 *     provider: "elevenlabs_agent",
 *     primaryUnits: durationSeconds / 60,
 *     tenantId: organizationId,
 *     userId,
 *   });
 */
export function recordVoiceSessionCost(
  opts: RecordVoiceSessionCostOptions,
): void {
  const result = computeVoiceCostUsd(opts.provider, {
    primaryUnits: opts.primaryUnits,
    secondaryUnits: opts.secondaryUnits,
    at: opts.occurredAt,
  });

  if (!result) {
    unknownVoiceProvider.add(1, { provider: opts.provider });
    return;
  }

  voiceCostUsd.record(result.usd, {
    provider: opts.provider,
    tenant_id: opts.tenantId ?? "unknown",
    user_id: opts.userId ?? "system",
    pricing_version: result.price.entry.effectiveFrom,
    // SOURCE_MODULES enum is bounded (~25 slugs) — safe label cardinality.
    // Keeps real-time Better Stack dashboards able to break down voice
    // spend by feature module without joining back to Postgres.
    source_module: opts.sourceModule ?? "unknown",
  });

  // Dual-write to long-retention CostEvent ledger.
  emitCostEvent({
    occurredAt: opts.occurredAt ?? new Date(),
    organizationId: opts.tenantId ?? null,
    userId: opts.userId ?? null,
    serviceType: voiceServiceType(opts.provider, result.price.entry.unit),
    provider: opts.provider,
    model: opts.model ?? null,
    sourceModule: opts.sourceModule ?? "unknown",
    sourceType: opts.sourceType ?? null,
    sourceId: opts.sourceId ?? null,
    unitPrimaryType: result.price.entry.unit,
    unitPrimaryCount: opts.primaryUnits,
    unitSecondaryType: result.price.entry.secondaryUnit ?? null,
    unitSecondaryCount:
      result.price.entry.secondaryUnit !== undefined
        ? opts.secondaryUnits ?? null
        : null,
    requestCount: 1,
    usdAmount: result.usd,
    pricingVersion: result.price.entry.effectiveFrom,
    metadata: opts.metadata ?? null,
  });
}
