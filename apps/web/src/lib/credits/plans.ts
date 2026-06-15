import type { CreditFeature } from "./types";

export const CREDIT_FEATURE_LABELS: Record<CreditFeature, string> = {
  cv_analysis: "Resume analysis",
  speech_session: "Speech coaching session",
  work_simulation: "Work simulation",
  ai_interview: "AI interview",
  cv_builder_suggestion: "Resume builder suggestion",
  cv_builder_script_generation: "Resume builder script generation",
};

export const CREDIT_FEATURE_COST: Record<CreditFeature, number> = {
  cv_analysis: 1,
  speech_session: 2,
  work_simulation: 4,
  // Base per-run display; dynamic rates handled at call sites when needed.
  ai_interview: 2,
  cv_builder_suggestion: 0,
  cv_builder_script_generation: 0,
};
