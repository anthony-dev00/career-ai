/**
 * Pluggable hook for dual-write to a long-retention cost ledger.
 *
 * The logger package emits OTel metrics for short-retention observability.
 * Apps that want forever-history (finance, MRR, audit) register a hook
 * via `setCostEventHook` and the logger fires it on every priced LLM /
 * voice emission. Keeps logger Prisma-free.
 *
 * Wired in apps/web and apps/ai by `attachCostSink(prisma)` from
 * `@thorneai/cost-sink`. Apps that don't register get OTel-only behavior.
 */

export interface LoggerCostEvent {
  occurredAt: Date;
  organizationId?: string | null;
  userId?: string | null;
  serviceType:
    | "llm"
    | "voice"
    | "tts"
    | "stt"
    | "webrtc"
    | "embedding"
    | "image_gen"
    | "api";
  provider: string;
  model?: string | null;
  sourceModule: string;
  sourceType?: string | null;
  sourceId?: string | null;
  unitPrimaryType: string;
  unitPrimaryCount: number;
  unitSecondaryType?: string | null;
  unitSecondaryCount?: number | null;
  requestCount?: number;
  usdAmount: number;
  pricingVersion: string;
  region?: string | null;
  metadata?: Record<string, unknown> | null;
}

export type CostEventHook = (event: LoggerCostEvent) => void;

let registeredHook: CostEventHook | null = null;

export function setCostEventHook(hook: CostEventHook | null): void {
  registeredHook = hook;
}

export function emitCostEvent(event: LoggerCostEvent): void {
  if (!registeredHook) return;
  try {
    registeredHook(event);
  } catch (err) {
    // Hook errors must not break OTel emission.
    // eslint-disable-next-line no-console
    console.warn("[logger][cost-sink-hook] threw", err);
  }
}
