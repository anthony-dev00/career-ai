import { describe, expect, it } from "vitest";

import {
  formatCVAnalysisHeroFeedback,
  formatCVAnalysisHeroScore,
  formatCVAnalysisHeroTarget,
  formatCVAnalysisHeroUploads,
  formatCVBuilderHeroCount,
  formatCVBuilderHeroHistory,
  formatCVBuilderHeroLatest,
  formatCVBuilderHeroSections,
} from "@/lib/cv/setup-hero-utils";

describe("cv setup hero utils", () => {
  it("formats resume analyzer metrics from persisted analysis data", () => {
    expect(formatCVAnalysisHeroUploads(2)).toBe("2 resumes");
    expect(formatCVAnalysisHeroScore(82.4)).toBe("82%");
    expect(formatCVAnalysisHeroFeedback(1)).toBe("Ready");
    expect(formatCVAnalysisHeroTarget("Product Manager")).toBe(
      "Product Manager",
    );
  });

  it("formats empty resume analyzer state", () => {
    expect(formatCVAnalysisHeroUploads(0)).toBe("0 resumes");
    expect(formatCVAnalysisHeroScore(null)).toBe("No score yet");
    expect(formatCVAnalysisHeroFeedback(0)).toBe("After upload");
    expect(formatCVAnalysisHeroTarget(null)).toBe("Add target role");
  });

  it("formats resume builder metrics from available persisted sources", () => {
    expect(formatCVBuilderHeroCount(1)).toBe("1 draft");
    expect(formatCVBuilderHeroLatest("Spring Resume")).toBe("Spring Resume");
    expect(formatCVBuilderHeroSections(13)).toBe("13 sections");
    expect(formatCVBuilderHeroHistory(1)).toBe("1 saved");
  });

  it("formats empty resume builder state", () => {
    expect(formatCVBuilderHeroCount(0)).toBe("0 drafts");
    expect(formatCVBuilderHeroLatest(null)).toBe("Start draft");
    expect(formatCVBuilderHeroHistory(0)).toBe("0 saved");
  });
});
