import { describe, expect, it } from "vitest";

import {
  countInterviewQuestionPrompts,
  formatInterviewHeroDuration,
  formatInterviewHeroFeedback,
  formatInterviewHeroHistory,
  formatInterviewHeroPromptCount,
} from "@/lib/interview/setup-hero-utils";

describe("interview setup hero utils", () => {
  it("formats hero metrics from interview data", () => {
    expect(formatInterviewHeroDuration(390_000)).toBe("~7 min");
    expect(formatInterviewHeroPromptCount(5)).toBe("5 prompts");
    expect(formatInterviewHeroFeedback(2)).toBe("Instant");
    expect(formatInterviewHeroHistory(1)).toBe("1 past session");
  });

  it("falls back when the user has no interview data", () => {
    expect(formatInterviewHeroDuration(null)).toBe("Not started");
    expect(formatInterviewHeroPromptCount(0)).toBe("No prompts yet");
    expect(formatInterviewHeroFeedback(0)).toBe("After session");
    expect(formatInterviewHeroHistory(0)).toBe("0 past sessions");
  });

  it("uses scored questions before transcript turns", () => {
    expect(
      countInterviewQuestionPrompts(
        [{ question: "Tell me about yourself." }, { question: "" }],
        [{ role: "ai" }, { role: "user" }, { role: "ai" }],
      ),
    ).toBe(1);
  });

  it("uses AI transcript turns when scores are not available", () => {
    expect(
      countInterviewQuestionPrompts([], [
        { role: "ai" },
        { role: "user" },
        { role: "ai" },
      ]),
    ).toBe(2);
  });
});
