/**
 * Versioned pricing table for voice-provider infrastructure costs (Node mirror).
 *
 * Mirrors `apps/service/lib/common/voice_pricing.py`. Kept in sync manually —
 * if rates churn faster than monthly, codegen from a shared YAML.
 *
 * To update a price: APPEND a new entry to the provider's `versions` array.
 * NEVER mutate existing entries — historical cost data depends on stability.
 */

export type VoiceProvider =
  | "elevenlabs"
  | "elevenlabs_agent"
  | "deepgram"
  | "livekit"
  | "openai";

export type VoiceUnit =
  | "characters"
  | "seconds"
  | "minutes"
  | "input_tokens"
  | "output_tokens";

export interface VoicePricingEntry {
  /** ISO date "YYYY-MM-DD". Entry applies at-or-after until the next entry. */
  effectiveFrom: string;
  unit: VoiceUnit;
  usdPerUnit: number;
  /** For providers billed on two axes (e.g. token-based with separate input/output rates). */
  secondaryUnit?: VoiceUnit;
  secondaryUsdPerUnit?: number;
}

export interface ResolvedVoicePrice {
  entry: VoicePricingEntry;
  provider: VoiceProvider;
}

export const VOICE_PRICING_TABLE: Record<VoiceProvider, VoicePricingEntry[]> = {
  elevenlabs: [
    { effectiveFrom: "2026-01-01", unit: "characters", usdPerUnit: 0.00005 },
    // 2026-05-04 worst-case ceiling: Multilingual v2 API rate ($0.12/1k chars).
    { effectiveFrom: "2026-05-04", unit: "characters", usdPerUnit: 0.00012 },
  ],
  elevenlabs_agent: [
    // ElevenLabs Conversational AI Agents — used by the interview path
    // (apps/web/src/components/interview/InterviewSessionClient.tsx).
    // Worst-case ceiling = Premium tier × buffer for LLM passthrough.
    // See voice_pricing.py docstring for tier breakdown.
    { effectiveFrom: "2026-05-04", unit: "minutes", usdPerUnit: 0.16 },
  ],
  deepgram: [
    { effectiveFrom: "2026-01-01", unit: "seconds", usdPerUnit: 0.0000717 },
    // 2026-05-04 worst-case: Nova-3 Multilingual streaming undiscounted
    // ($0.0092/min → ~$0.0001533/sec).
    { effectiveFrom: "2026-05-04", unit: "seconds", usdPerUnit: 0.0001533 },
  ],
  livekit: [
    { effectiveFrom: "2026-01-01", unit: "minutes", usdPerUnit: 0.0023 },
    // 2026-05-04 corrected: WebRTC overage only (Ship tier $0.0005/min).
    // We run our own agent in Python; agent-session SKU does NOT apply.
    { effectiveFrom: "2026-05-04", unit: "minutes", usdPerUnit: 0.0005 },
  ],
  openai: [
    // Voice agent's LLM portion uses standard chat completions. Mirrors
    // gpt-5 worst-case rates: $1.25/M input, $10/M output.
    {
      effectiveFrom: "2026-05-04",
      unit: "input_tokens",
      usdPerUnit: 1.25 / 1_000_000,
      secondaryUnit: "output_tokens",
      secondaryUsdPerUnit: 10.0 / 1_000_000,
    },
  ],
};

/**
 * Returns the pricing entry effective at `at` for the given provider,
 * else null.
 */
export function readVoicePriceAt(
  provider: VoiceProvider,
  at: Date,
): ResolvedVoicePrice | null {
  const entries = VOICE_PRICING_TABLE[provider];
  if (!entries || entries.length === 0) return null;
  const sorted = [...entries].sort(
    (a, b) =>
      new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime(),
  );
  const entry = sorted.find((e) => new Date(e.effectiveFrom) <= at);
  return entry ? { entry, provider } : null;
}

/**
 * Compute USD for a voice-session usage record.
 *
 * `secondaryUnits` is consumed only when the entry has a `secondaryUnit`
 * set (e.g. token-based providers with separate input/output rates).
 */
export function computeVoiceCostUsd(
  provider: VoiceProvider,
  opts: {
    primaryUnits: number;
    secondaryUnits?: number;
    at?: Date;
  },
): { usd: number; price: ResolvedVoicePrice } | null {
  const at = opts.at ?? new Date();
  const price = readVoicePriceAt(provider, at);
  if (!price) return null;
  let usd = opts.primaryUnits * price.entry.usdPerUnit;
  if (
    price.entry.secondaryUnit !== undefined &&
    price.entry.secondaryUsdPerUnit !== undefined &&
    opts.secondaryUnits !== undefined
  ) {
    usd += opts.secondaryUnits * price.entry.secondaryUsdPerUnit;
  }
  return { usd, price };
}
