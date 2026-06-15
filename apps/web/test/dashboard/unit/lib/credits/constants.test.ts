import { describe, expect, it } from "vitest";

import {
  DEFAULT_DAILY_SESSION_LIMITS,
  SESSION_TABLE_MAP,
  TRANSACTION_RATE_LIMIT_FEATURES,
} from "@/lib/credits/constants";

// ---------------------------------------------------------------------------
// DEFAULT_DAILY_SESSION_LIMITS
// ---------------------------------------------------------------------------

describe("DEFAULT_DAILY_SESSION_LIMITS", () => {
  it("cv_analysis limit is 8", () => {
    expect(DEFAULT_DAILY_SESSION_LIMITS["cv_analysis"]).toBe(8);
  });

  it("speech_session limit is 15", () => {
    expect(DEFAULT_DAILY_SESSION_LIMITS["speech_session"]).toBe(15);
  });

  it("ai_interview limit is 8", () => {
    expect(DEFAULT_DAILY_SESSION_LIMITS["ai_interview"]).toBe(8);
  });

  it("work_simulation limit is 8", () => {
    expect(DEFAULT_DAILY_SESSION_LIMITS["work_simulation"]).toBe(8);
  });

  it("cv_builder_suggestion limit is 50", () => {
    expect(DEFAULT_DAILY_SESSION_LIMITS["cv_builder_suggestion"]).toBe(50);
  });

  it("cv_analysis limit is 8", () => {
    expect(DEFAULT_DAILY_SESSION_LIMITS["cv_analysis"]).toBe(8);
  });

  it("total limit is 30", () => {
    expect(DEFAULT_DAILY_SESSION_LIMITS["total"]).toBe(30);
  });

  it("contains the expected core keys", () => {
    const keys = Object.keys(DEFAULT_DAILY_SESSION_LIMITS).sort();
    expect(keys).toEqual(
      [
        "ai_interview",
        "cv_analysis",
        "cv_builder_suggestion",
        "speech_session",
        "total",
        "work_simulation",
      ],
    );
  });

  it("does not expose the retired self-advocacy module key", () => {
    expect(DEFAULT_DAILY_SESSION_LIMITS).not.toHaveProperty(
      "self_advocacy_module",
    );
  });
});

// ---------------------------------------------------------------------------
// SESSION_TABLE_MAP
// ---------------------------------------------------------------------------

describe("SESSION_TABLE_MAP", () => {
  it("maps cv_analysis to cVAnalysisSession", () => {
    expect(SESSION_TABLE_MAP["cv_analysis"]).toBe("cVAnalysisSession");
  });

  it("maps speech_session to speechCoachSession", () => {
    expect(SESSION_TABLE_MAP["speech_session"]).toBe("speechCoachSession");
  });

  it("maps ai_interview to interviewSession", () => {
    expect(SESSION_TABLE_MAP["ai_interview"]).toBe("interviewSession");
  });

  it("maps work_simulation to simulationSession", () => {
    expect(SESSION_TABLE_MAP["work_simulation"]).toBe("simulationSession");
  });

  it("cv_builder_suggestion is NOT in SESSION_TABLE_MAP (uses transaction-based counting)", () => {
    expect(Object.prototype.hasOwnProperty.call(SESSION_TABLE_MAP, "cv_builder_suggestion")).toBe(false);
  });

  it("'total' is NOT in SESSION_TABLE_MAP", () => {
    expect(Object.prototype.hasOwnProperty.call(SESSION_TABLE_MAP, "total")).toBe(false);
  });

  it("all feature keys in SESSION_TABLE_MAP also exist in DEFAULT_DAILY_SESSION_LIMITS", () => {
    for (const key of Object.keys(SESSION_TABLE_MAP)) {
      expect(
        Object.prototype.hasOwnProperty.call(DEFAULT_DAILY_SESSION_LIMITS, key),
        `Expected '${key}' to exist in DEFAULT_DAILY_SESSION_LIMITS`,
      ).toBe(true);
    }
  });

  it("does not map the retired self-advocacy module to a Prisma table", () => {
    expect(SESSION_TABLE_MAP).not.toHaveProperty("self_advocacy_module");
  });

  it("all Prisma model names in SESSION_TABLE_MAP are camelCase (no underscores)", () => {
    for (const [feature, modelName] of Object.entries(SESSION_TABLE_MAP)) {
      expect(
        modelName.includes("_"),
        `Prisma model name '${modelName}' for feature '${feature}' must not contain underscores`,
      ).toBe(false);
    }
  });

  it("all Prisma model names in SESSION_TABLE_MAP are non-empty strings", () => {
    for (const modelName of Object.values(SESSION_TABLE_MAP)) {
      expect(typeof modelName).toBe("string");
      expect(modelName.length).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
// TRANSACTION_RATE_LIMIT_FEATURES
// ---------------------------------------------------------------------------

describe("TRANSACTION_RATE_LIMIT_FEATURES", () => {
  it("cv_builder_suggestion IS in TRANSACTION_RATE_LIMIT_FEATURES", () => {
    expect(TRANSACTION_RATE_LIMIT_FEATURES.has("cv_builder_suggestion")).toBe(true);
  });

  it("has exactly 1 entry (cv_builder_suggestion only)", () => {
    expect(TRANSACTION_RATE_LIMIT_FEATURES.size).toBe(1);
  });

  it("'total' is NOT in TRANSACTION_RATE_LIMIT_FEATURES", () => {
    expect(TRANSACTION_RATE_LIMIT_FEATURES.has("total")).toBe(false);
  });

  it("speech_session is NOT in TRANSACTION_RATE_LIMIT_FEATURES", () => {
    expect(TRANSACTION_RATE_LIMIT_FEATURES.has("speech_session")).toBe(false);
  });

  it("ai_interview is NOT in TRANSACTION_RATE_LIMIT_FEATURES", () => {
    expect(TRANSACTION_RATE_LIMIT_FEATURES.has("ai_interview")).toBe(false);
  });

  it("work_simulation is NOT in TRANSACTION_RATE_LIMIT_FEATURES", () => {
    expect(TRANSACTION_RATE_LIMIT_FEATURES.has("work_simulation")).toBe(false);
  });

});

// ---------------------------------------------------------------------------
// Cross-constant invariants
// ---------------------------------------------------------------------------

describe("cross-constant invariants", () => {
  it("'total' is in DEFAULT_DAILY_SESSION_LIMITS but NOT in SESSION_TABLE_MAP or TRANSACTION_RATE_LIMIT_FEATURES", () => {
    expect(Object.prototype.hasOwnProperty.call(DEFAULT_DAILY_SESSION_LIMITS, "total")).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(SESSION_TABLE_MAP, "total")).toBe(false);
    expect(TRANSACTION_RATE_LIMIT_FEATURES.has("total")).toBe(false);
  });

  it("every key in SESSION_TABLE_MAP is absent from TRANSACTION_RATE_LIMIT_FEATURES", () => {
    for (const key of Object.keys(SESSION_TABLE_MAP)) {
      expect(
        TRANSACTION_RATE_LIMIT_FEATURES.has(key),
        `'${key}' should not appear in both SESSION_TABLE_MAP and TRANSACTION_RATE_LIMIT_FEATURES`,
      ).toBe(false);
    }
  });

  it("every key in TRANSACTION_RATE_LIMIT_FEATURES is absent from SESSION_TABLE_MAP", () => {
    for (const key of TRANSACTION_RATE_LIMIT_FEATURES) {
      expect(
        Object.prototype.hasOwnProperty.call(SESSION_TABLE_MAP, key),
        `'${key}' should not appear in both TRANSACTION_RATE_LIMIT_FEATURES and SESSION_TABLE_MAP`,
      ).toBe(false);
    }
  });
});
