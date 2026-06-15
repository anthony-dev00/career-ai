import { describe, expect, it } from "vitest";

import {
  calculatePoolRemaining,
  computeFractionalDebit,
} from "@/lib/server/pool-credits";

// ---------------------------------------------------------------------------
// calculatePoolRemaining
// ---------------------------------------------------------------------------

describe("calculatePoolRemaining", () => {
  it("returns correct remaining for a normal pool", () => {
    expect(calculatePoolRemaining({ creditsTotal: 100, bonusCredits: 20, creditsUsed: 50 })).toBe(70);
  });

  it("returns negative value when pool is overdrawn (SOFT policy)", () => {
    expect(calculatePoolRemaining({ creditsTotal: 50, bonusCredits: 0, creditsUsed: 60 })).toBe(-10);
  });

  it("returns zero when exactly exhausted", () => {
    expect(calculatePoolRemaining({ creditsTotal: 100, bonusCredits: 0, creditsUsed: 100 })).toBe(0);
  });

  it("returns full balance when nothing has been used", () => {
    expect(calculatePoolRemaining({ creditsTotal: 200, bonusCredits: 10, creditsUsed: 0 })).toBe(210);
  });

  it("handles an adjustment that reduced creditsUsed below zero (e.g. manual credit grant)", () => {
    // creditsUsed can technically be negative after an admin ADJUST
    expect(calculatePoolRemaining({ creditsTotal: 100, bonusCredits: 0, creditsUsed: -5 })).toBe(105);
  });

  it("returns correct result when all values are zero", () => {
    expect(calculatePoolRemaining({ creditsTotal: 0, bonusCredits: 0, creditsUsed: 0 })).toBe(0);
  });

  it("handles large numbers without overflow", () => {
    expect(
      calculatePoolRemaining({ creditsTotal: 10_000_000, bonusCredits: 5_000_000, creditsUsed: 3_000_000 }),
    ).toBe(12_000_000);
  });
});

// ---------------------------------------------------------------------------
// computeFractionalDebit
// ---------------------------------------------------------------------------

describe("computeFractionalDebit", () => {
  it("returns 0 when threshold is not crossed (staying under first 10)", () => {
    expect(computeFractionalDebit(3, 4)).toBe(0);
  });

  it("returns 1 when threshold is crossed exactly once", () => {
    expect(computeFractionalDebit(7, 5)).toBe(1);
  });

  it("returns 2 when threshold is crossed twice in one call", () => {
    // 3 + 19 = 22 → floor(22/10) - floor(3/10) = 2 - 0 = 2
    expect(computeFractionalDebit(3, 19)).toBe(2);
  });

  it("returns 1 when new units land exactly on the boundary (prior=0, new=10)", () => {
    expect(computeFractionalDebit(0, 10)).toBe(1);
  });

  it("returns 0 when zero units are added", () => {
    expect(computeFractionalDebit(5, 0)).toBe(0);
  });

  it("returns 0 when prior units are already at boundary and new units are 0", () => {
    expect(computeFractionalDebit(10, 0)).toBe(0);
  });

  it("returns 1 when prior is on boundary and new units cross the next boundary", () => {
    // prior=10 (already debited 1), newUnits=10 → total=20, floor(20/10)-floor(10/10) = 2-1 = 1
    expect(computeFractionalDebit(10, 10)).toBe(1);
  });

  it("returns 2 when starting from 0 and adding exactly 20 units", () => {
    // floor(20/10) - floor(0/10) = 2 - 0 = 2
    expect(computeFractionalDebit(0, 20)).toBe(2);
  });

  it("returns 0 when starting from 0 and adding only 9 units (threshold not reached)", () => {
    // floor(9/10) - floor(0/10) = 0 - 0 = 0
    expect(computeFractionalDebit(0, 9)).toBe(0);
  });
});
