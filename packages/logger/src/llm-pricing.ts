/**
 * Versioned LLM pricing table.
 *
 * Pricing is keyed by model name; each model has a list of PricingEntry,
 * one per pricing change. Historical events use the entry effective at the
 * event time — so retroactive cost analysis stays correct when prices change.
 *
 * To update a price: APPEND a new entry to the model's `versions` array.
 * NEVER mutate an existing entry — past data depends on entries staying stable.
 *
 * To add a new model: add a top-level key with one initial PricingEntry.
 */

export interface PricingEntry {
  /** ISO date "YYYY-MM-DD". Entry applies to LLM calls at-or-after this date until the next entry. */
  effectiveFrom: string;
  /** USD per 1000 input tokens. */
  inputPer1kTokens: number;
  /** USD per 1000 output tokens. */
  outputPer1kTokens: number;
  /** Optional: per-1k-token rate for cached prompts (OpenAI prompt-caching, Anthropic). */
  cachedInputPer1kTokens?: number;
}

export interface ModelPricing {
  provider: "openai" | "anthropic" | "google" | "fal";
  versions: PricingEntry[]; // any order; readPriceAt sorts internally
}

export const PRICING_TABLE: Record<string, ModelPricing> = {
  "gpt-5": {
    provider: "openai",
    versions: [
      { effectiveFrom: "2026-01-01", inputPer1kTokens: 0.005, outputPer1kTokens: 0.015 },
    ],
  },
  "gpt-5-mini": {
    provider: "openai",
    versions: [
      { effectiveFrom: "2026-01-01", inputPer1kTokens: 0.00015, outputPer1kTokens: 0.0006 },
      // 2026-05-04 — refreshed to latest published Pay-As-You-Go ceiling
      // ($0.25/M input, $2.00/M output). Slightly higher than the original
      // entry; pessimistic on cost estimates.
      { effectiveFrom: "2026-05-04", inputPer1kTokens: 0.00025, outputPer1kTokens: 0.002 },
    ],
  },
  "claude-sonnet-4-6": {
    provider: "anthropic",
    versions: [
      { effectiveFrom: "2026-02-01", inputPer1kTokens: 0.003, outputPer1kTokens: 0.015 },
    ],
  },
  "claude-opus-4-7": {
    provider: "anthropic",
    versions: [
      { effectiveFrom: "2026-04-01", inputPer1kTokens: 0.015, outputPer1kTokens: 0.075 },
    ],
  },
  "text-embedding-3-large": {
    provider: "openai",
    versions: [
      { effectiveFrom: "2026-01-01", inputPer1kTokens: 0.00013, outputPer1kTokens: 0 },
    ],
  },
};

export interface ResolvedPrice {
  entry: PricingEntry;
  provider: ModelPricing["provider"];
}

/**
 * Returns the pricing entry effective at `at` for the given model.
 * Returns null if model is unknown or no entry covers that timestamp
 * (i.e. all entries have effectiveFrom > at).
 */
export function readPriceAt(model: string, at: Date): ResolvedPrice | null {
  const m = PRICING_TABLE[model];
  if (!m) return null;
  // Sort newest-first; return first entry with effectiveFrom <= at.
  const sorted = [...m.versions].sort(
    (a, b) => new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime(),
  );
  const entry = sorted.find((v) => new Date(v.effectiveFrom) <= at);
  return entry ? { entry, provider: m.provider } : null;
}

/**
 * Compute USD cost for a single LLM request.
 * Returns null if pricing isn't resolvable (caller decides whether to log).
 */
export function computeCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
  at: Date = new Date(),
): { usd: number; price: ResolvedPrice } | null {
  const price = readPriceAt(model, at);
  if (!price) return null;
  const usd =
    (inputTokens / 1000) * price.entry.inputPer1kTokens +
    (outputTokens / 1000) * price.entry.outputPer1kTokens;
  return { usd, price };
}
