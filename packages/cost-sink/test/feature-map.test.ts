import { describe, it, expect } from "vitest";

import {
  FEATURE_LABELS,
  SOURCE_MODULE_TO_FEATURE,
  TOKENS_PER_USE,
  featureForSourceModule,
  type BilledFeature,
} from "../src/feature-map";
import { SOURCE_MODULES } from "../src/source-modules";

/**
 * feature-map tests.
 *
 * The map drives every billing computation: dashboards aggregate cost
 * per BilledFeature, which then divides by TOKENS_PER_USE to derive
 * "$ per Thorne Token cost basis". A stale or buggy map silently
 * misallocates revenue across features.
 *
 * Invariants we enforce:
 *   1. Every SOURCE_MODULES slug has an entry in SOURCE_MODULE_TO_FEATURE
 *      (no silent dropping into "unbilled" by omission).
 *   2. Every BilledFeature has both a TOKENS_PER_USE rate and a
 *      FEATURE_LABEL display string.
 *   3. featureForSourceModule handles null / undefined / unknown safely.
 */

describe("SOURCE_MODULE_TO_FEATURE", () => {
  it("maps every SOURCE_MODULES slug", () => {
    const slugs = Object.values(SOURCE_MODULES);
    for (const slug of slugs) {
      expect(SOURCE_MODULE_TO_FEATURE).toHaveProperty(slug);
    }
  });

  it("classifies AI-interview slugs to ai_interview", () => {
    expect(
      SOURCE_MODULE_TO_FEATURE[SOURCE_MODULES.INTERVIEW_VOICE_ELEVENLABS_AGENT],
    ).toBe("ai_interview");
    expect(
      SOURCE_MODULE_TO_FEATURE[SOURCE_MODULES.INTERVIEW_SCORING],
    ).toBe("ai_interview");
  });

  it("classifies all work-sim modules to work_simulation", () => {
    const workSimSlugs = Object.entries(SOURCE_MODULES)
      .filter(([key]) => key.startsWith("WORK_SIM"))
      .map(([, val]) => val);
    for (const slug of workSimSlugs) {
      expect(SOURCE_MODULE_TO_FEATURE[slug]).toBe("work_simulation");
    }
  });

  it("classifies speech modules to speech_session", () => {
    expect(SOURCE_MODULE_TO_FEATURE[SOURCE_MODULES.SPEECH_COACH]).toBe(
      "speech_session",
    );
    expect(SOURCE_MODULE_TO_FEATURE[SOURCE_MODULES.SPEECH_STRUCTURE]).toBe(
      "speech_session",
    );
  });

  it("marks curriculum + embedding as unbilled (null)", () => {
    expect(SOURCE_MODULE_TO_FEATURE[SOURCE_MODULES.CURRICULUM_LESSON]).toBeNull();
    expect(SOURCE_MODULE_TO_FEATURE[SOURCE_MODULES.CURRICULUM_QUIZ]).toBeNull();
    expect(SOURCE_MODULE_TO_FEATURE[SOURCE_MODULES.CURRICULUM_IMAGE_GEN]).toBeNull();
    expect(SOURCE_MODULE_TO_FEATURE[SOURCE_MODULES.CURRICULUM_AI_EDIT_ELEMENT]).toBeNull();
    expect(SOURCE_MODULE_TO_FEATURE[SOURCE_MODULES.CURRICULUM_AI_EDIT_INLINE]).toBeNull();
    expect(
      SOURCE_MODULE_TO_FEATURE[SOURCE_MODULES.EMBEDDING_CURRICULUM_SEARCH],
    ).toBeNull();
  });

  it("does not expose a retired self-advocacy source module mapping", () => {
    expect(Object.keys(SOURCE_MODULE_TO_FEATURE)).not.toContain(
      "self_advocacy.blueprint",
    );
  });
});

describe("TOKENS_PER_USE", () => {
  it("matches the canonical CREDIT_FEATURE_COST source-of-truth values", () => {
    // Source: apps/web/src/lib/credits/plans.ts CREDIT_FEATURE_COST
    expect(TOKENS_PER_USE.cv_analysis).toBe(1);
    expect(TOKENS_PER_USE.speech_session).toBe(2);
    expect(TOKENS_PER_USE.work_simulation).toBe(4);
    expect(TOKENS_PER_USE.ai_interview).toBe(2);
    expect(TOKENS_PER_USE.cv_builder_suggestion).toBe(0);
    expect(TOKENS_PER_USE.cv_builder_script_generation).toBe(0);
  });

  it("does not expose retired self-advocacy token pricing", () => {
    expect(TOKENS_PER_USE).not.toHaveProperty("self_advocacy_module");
  });

  it("has an entry for every BilledFeature label", () => {
    const features = Object.keys(FEATURE_LABELS) as BilledFeature[];
    for (const f of features) {
      expect(TOKENS_PER_USE[f]).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("FEATURE_LABELS", () => {
  it("provides a non-empty display string for every BilledFeature", () => {
    for (const [feature, label] of Object.entries(FEATURE_LABELS)) {
      expect(label, `label for ${feature}`).toBeTypeOf("string");
      expect(label.length).toBeGreaterThan(0);
    }
  });
});

describe("featureForSourceModule", () => {
  it("returns the mapped feature for a known slug", () => {
    expect(featureForSourceModule("interview.scoring")).toBe("ai_interview");
  });

  it("returns null for null input", () => {
    expect(featureForSourceModule(null)).toBeNull();
  });

  it("returns null for undefined input", () => {
    expect(featureForSourceModule(undefined)).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(featureForSourceModule("")).toBeNull();
  });

  it("returns null for unknown slugs (no silent default-bucket)", () => {
    expect(featureForSourceModule("future.feature.xyz")).toBeNull();
  });
});
