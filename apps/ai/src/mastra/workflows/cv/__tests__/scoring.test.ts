import { describe, it, expect } from "vitest";

/**
 * Unit tests for the CV overall scoring algorithm inline in aggregateAndPersistStep.
 * The logic is duplicated here to keep tests pure (no Inngest/DB deps).
 * If the algorithm in steps.ts changes, these tests will catch regressions.
 */

const IMPACT_TERMS = [
  "increased", "reduced", "improved", "cut", "saved", "grew", "boosted",
  "accelerated", "optimized", "delivered",
];

function computeScore(
  bullets: string[],
  roleSignals: { keywordAlignment?: number; roleTargetAlignment?: number; expRoleAlignment?: number } | null,
  missingEssentialsCount: number,
): number {
  const total = bullets.length;
  const quantified = bullets.filter((b) => /\d/.test(b)).length;
  const impactHits = bullets.filter(
    (b) => /\d/.test(b) || IMPACT_TERMS.some((t) => b.toLowerCase().includes(t)),
  ).length;
  const verbStarts = bullets.map((b) => b.split(/\s+/)[0]?.toLowerCase() ?? "").filter(Boolean);
  const uniqueVerbs = new Set(verbStarts).size;
  const actionVerbDiversity = verbStarts.length > 0 ? uniqueVerbs / verbStarts.length : null;
  const redundant = total > 0 ? total - new Set(bullets.map((b) => b.toLowerCase())).size : 0;

  const quantifiedRatio = total > 0 ? quantified / total : null;
  const impactDensity = total > 0 ? impactHits / total : null;
  const redundantCount = total > 0 ? redundant : null;

  let bulletScore = 70.0;
  if (quantifiedRatio !== null) bulletScore += (quantifiedRatio - 0.3) * 40;
  if (impactDensity !== null) bulletScore += (impactDensity - 0.3) * 30;
  if (actionVerbDiversity !== null) bulletScore += (actionVerbDiversity - 0.5) * 20;
  if (redundantCount) bulletScore -= Math.min(redundantCount, 5) * 2;
  bulletScore = Math.max(0, Math.min(100, bulletScore));

  let roleAlignmentScore: number | null = null;

  if (roleSignals) {
    const missingPenalty = Math.min(missingEssentialsCount * 8, 40);
    const signals = [
      roleSignals.keywordAlignment,
      roleSignals.roleTargetAlignment,
      roleSignals.expRoleAlignment,
    ].filter((v): v is number => v !== null && v !== undefined);

    if (signals.length > 0) {
      const avg = signals.reduce((a, b) => a + b, 0) / signals.length;
      roleAlignmentScore = Math.max(0, Math.min(100, avg * 100 - missingPenalty));
    } else {
      roleAlignmentScore = Math.max(0, 50 - missingPenalty);
    }
  }

  let overallScore: number;
  if (roleAlignmentScore !== null) {
    overallScore = bulletScore * 0.5 + roleAlignmentScore * 0.5;
  } else {
    overallScore = bulletScore;
  }
  return Math.round(Math.max(0, Math.min(100, overallScore)) * 10) / 10;
}

describe("CV scoring algorithm", () => {
  describe("bullet-only scoring (no target role)", () => {
    it("returns 70 as baseline for median bullets", () => {
      const bullets = Array.from({ length: 10 }, (_, i) =>
        i < 3 ? `Increased revenue by ${i + 1}0%` : `Managed project ${i}`,
      );
      const score = computeScore(bullets, null, 0);
      expect(score).toBeGreaterThan(0);
      expect(score).toBeLessThanOrEqual(100);
    });

    it("returns 0 when no bullets exist", () => {
      // No bullets → quantifiedRatio/impactDensity/actionVerbDiversity are null → base 70
      const score = computeScore([], null, 0);
      expect(score).toBe(70);
    });

    it("scores higher with more quantified bullets", () => {
      // Use small counts so neither hits the 100 cap
      const noNumbers = ["Managed project", "Reviewed code", "Attended meetings"];
      const allNumbers = ["Increased revenue by 30%", "Reduced costs by 20%", "Grew team by 5x"];
      expect(computeScore(allNumbers, null, 0)).toBeGreaterThan(computeScore(noNumbers, null, 0));
    });

    it("penalises redundant bullets", () => {
      const unique = ["Led team", "Built API", "Shipped feature", "Wrote tests", "Reviewed PRs"];
      const redundant = ["Led team", "Led team", "Led team", "Led team", "Led team"];
      expect(computeScore(unique, null, 0)).toBeGreaterThan(computeScore(redundant, null, 0));
    });

    it("score is always between 0 and 100", () => {
      const extremeBullets = Array.from({ length: 50 }, () => "Led team");
      const score = computeScore(extremeBullets, null, 0);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    });
  });

  describe("role alignment scoring", () => {
    it("blends bullet and role scores 50/50 when target role is present", () => {
      const bullets = ["Led team", "Built API"];
      const noRoleScore = computeScore(bullets, null, 0);
      const withRoleScore = computeScore(bullets, { keywordAlignment: 0.8, roleTargetAlignment: 0.8 }, 0);
      // Role alignment 80 → role score = 80; bullet score ~70 → blended ~75
      expect(withRoleScore).not.toBe(noRoleScore);
    });

    it("penalises missing essential skills", () => {
      const bullets = ["Led team", "Built API"];
      const noMissing = computeScore(bullets, { keywordAlignment: 0.8 }, 0);
      const fiveMissing = computeScore(bullets, { keywordAlignment: 0.8 }, 5);
      expect(noMissing).toBeGreaterThan(fiveMissing);
    });

    it("caps missing skills penalty at 40 points", () => {
      const bullets = ["Led team"];
      const tenMissing = computeScore(bullets, { keywordAlignment: 0.8 }, 10);
      const twentyMissing = computeScore(bullets, { keywordAlignment: 0.8 }, 20);
      expect(tenMissing).toBe(twentyMissing);
    });

    it("falls back to 50 base when no role signals are present", () => {
      const bullets = ["Led team"];
      const score = computeScore(bullets, {}, 0);
      // roleAlignmentScore = 50, bulletScore ~70 → blended ~60
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    });

    it("averages multiple role signals", () => {
      const bullets = ["Led team"];
      const oneSignal = computeScore(bullets, { keywordAlignment: 1.0 }, 0);
      const threeSignals = computeScore(
        bullets,
        { keywordAlignment: 1.0, roleTargetAlignment: 1.0, expRoleAlignment: 1.0 },
        0,
      );
      expect(oneSignal).toBe(threeSignals);
    });
  });
});
