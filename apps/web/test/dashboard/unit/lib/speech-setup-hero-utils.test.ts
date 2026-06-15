import { describe, expect, it } from "vitest";

import {
  formatSpeechHeroDuration,
  formatSpeechHeroFeedback,
  formatSpeechHeroFocus,
  formatSpeechHeroHistory,
} from "@/lib/speech/setup-hero-utils";

describe("speech setup hero utils", () => {
  it("formats persisted speech coach metrics", () => {
    expect(formatSpeechHeroDuration(245)).toBe("~4 min");
    expect(formatSpeechHeroFeedback(true)).toBe("Ready");
    expect(formatSpeechHeroFocus("Software Developer", "STEM")).toBe(
      "Software Developer",
    );
    expect(formatSpeechHeroHistory(1)).toBe("1 session");
  });

  it("formats empty speech coach state", () => {
    expect(formatSpeechHeroDuration(null)).toBe("Not started");
    expect(formatSpeechHeroFeedback(false)).toBe("After recording");
    expect(formatSpeechHeroFocus(null, null)).toBe("Choose role");
    expect(formatSpeechHeroHistory(0)).toBe("0 sessions");
  });
});
