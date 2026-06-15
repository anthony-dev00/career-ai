import { describe, it, expect } from "vitest";

import {
  computeVoiceCostUsd,
  readVoicePriceAt,
  VOICE_PRICING_TABLE,
} from "../src/voice-pricing";

/**
 * Voice-pricing tests.
 *
 * Pricing is append-only and the dashboard reprices retroactively from
 * `effectiveFrom` boundaries. We verify the lookup picks the correct
 * entry across the boundary and that compute multiplies by both axes
 * when a secondary unit is set (token-based providers).
 */

describe("readVoicePriceAt", () => {
  it("returns null for an unknown provider", () => {
    expect(
      readVoicePriceAt("not_a_provider" as never, new Date()),
    ).toBeNull();
  });

  it("returns null when all entries postdate `at`", () => {
    // ElevenLabs's earliest entry is 2026-01-01.
    expect(
      readVoicePriceAt("elevenlabs", new Date("2025-12-01T00:00:00Z")),
    ).toBeNull();
  });

  it("picks the most recent entry at-or-before `at`", () => {
    // ElevenLabs has two entries: 2026-01-01 and 2026-05-04.
    const priceMid = readVoicePriceAt(
      "elevenlabs",
      new Date("2026-03-01T00:00:00Z"),
    );
    expect(priceMid?.entry.effectiveFrom).toBe("2026-01-01");
    expect(priceMid?.entry.usdPerUnit).toBe(0.00005);

    const priceLate = readVoicePriceAt(
      "elevenlabs",
      new Date("2026-06-01T00:00:00Z"),
    );
    expect(priceLate?.entry.effectiveFrom).toBe("2026-05-04");
    expect(priceLate?.entry.usdPerUnit).toBe(0.00012);
  });
});

describe("computeVoiceCostUsd", () => {
  it("computes per-minute pricing for elevenlabs_agent", () => {
    const result = computeVoiceCostUsd("elevenlabs_agent", {
      primaryUnits: 10, // 10 minutes
      at: new Date("2026-06-01T00:00:00Z"),
    });
    expect(result?.usd).toBeCloseTo(10 * 0.16, 6);
  });

  it("returns null when pricing isn't resolvable", () => {
    expect(
      computeVoiceCostUsd("elevenlabs", {
        primaryUnits: 1000,
        at: new Date("2025-01-01T00:00:00Z"),
      }),
    ).toBeNull();
  });

  it("includes secondary axis for two-axis billing (openai voice tokens)", () => {
    const result = computeVoiceCostUsd("openai", {
      primaryUnits: 1_000_000, // 1M input tokens → $1.25
      secondaryUnits: 1_000_000, // 1M output tokens → $10
      at: new Date("2026-06-01T00:00:00Z"),
    });
    expect(result?.usd).toBeCloseTo(1.25 + 10.0, 4);
  });

  it("ignores secondaryUnits when entry has no secondary axis", () => {
    // elevenlabs_agent has no secondaryUnit defined.
    const result = computeVoiceCostUsd("elevenlabs_agent", {
      primaryUnits: 5,
      secondaryUnits: 9999, // ignored
      at: new Date("2026-06-01T00:00:00Z"),
    });
    expect(result?.usd).toBeCloseTo(5 * 0.16, 6);
  });
});

describe("VOICE_PRICING_TABLE shape", () => {
  it("has at least one entry per known provider", () => {
    for (const [provider, entries] of Object.entries(VOICE_PRICING_TABLE)) {
      expect(entries.length, provider).toBeGreaterThan(0);
    }
  });

  it("never has a negative usdPerUnit (catches bad copy-paste)", () => {
    for (const entries of Object.values(VOICE_PRICING_TABLE)) {
      for (const e of entries) {
        expect(e.usdPerUnit).toBeGreaterThanOrEqual(0);
        if (e.secondaryUsdPerUnit !== undefined) {
          expect(e.secondaryUsdPerUnit).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });
});
