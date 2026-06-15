import { describe, it, expect } from "vitest";

import {
  computeCostUsd,
  PRICING_TABLE,
  readPriceAt,
} from "../src/llm-pricing";

/**
 * LLM-pricing tests. The dashboard relies on every model having a stable
 * effectiveFrom history. A regression here puts the wrong dollar amount
 * on every request span, with no easy way to detect downstream.
 */

describe("readPriceAt", () => {
  it("returns null for unknown model", () => {
    expect(readPriceAt("imaginary-model", new Date())).toBeNull();
  });

  it("picks the most recent entry at-or-before `at`", () => {
    const earlier = readPriceAt("gpt-5-mini", new Date("2026-03-01T00:00:00Z"));
    expect(earlier?.entry.effectiveFrom).toBe("2026-01-01");
    expect(earlier?.entry.inputPer1kTokens).toBe(0.00015);

    const later = readPriceAt("gpt-5-mini", new Date("2026-06-01T00:00:00Z"));
    expect(later?.entry.effectiveFrom).toBe("2026-05-04");
    expect(later?.entry.inputPer1kTokens).toBe(0.00025);
  });
});

describe("computeCostUsd", () => {
  it("computes input + output cost from per-1k rates", () => {
    // gpt-5: $0.005 input / $0.015 output per 1k tokens.
    const result = computeCostUsd(
      "gpt-5",
      1000,
      500,
      new Date("2026-06-01T00:00:00Z"),
    );
    expect(result?.usd).toBeCloseTo(0.005 + 0.5 * 0.015, 6);
  });

  it("returns null when model isn't priced", () => {
    expect(computeCostUsd("imaginary", 100, 100, new Date())).toBeNull();
  });

  it("treats 0 tokens as $0 (does not blow up)", () => {
    const result = computeCostUsd("gpt-5", 0, 0, new Date("2026-06-01"));
    expect(result?.usd).toBe(0);
  });
});

describe("PRICING_TABLE shape", () => {
  it("has at least one entry per known model", () => {
    for (const [model, m] of Object.entries(PRICING_TABLE)) {
      expect(m.versions.length, model).toBeGreaterThan(0);
    }
  });

  it("never has a negative rate", () => {
    for (const m of Object.values(PRICING_TABLE)) {
      for (const e of m.versions) {
        expect(e.inputPer1kTokens).toBeGreaterThanOrEqual(0);
        expect(e.outputPer1kTokens).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
