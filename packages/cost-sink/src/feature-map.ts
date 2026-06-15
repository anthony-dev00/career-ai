/**
 * Maps internal `source_module` slugs to user-facing token-billed features
 * + the integer Thorne-token cost per use of that feature.
 *
 * Source of truth for tokens-per-use: apps/web/src/lib/credits/plans.ts
 * (CREDIT_FEATURE_COST). This mirror lets the cost dashboard compute
 * "$/Thorne-token cost basis" without dragging the whole credits module
 * into a server analytics path.
 *
 * UNBILLED modules (admin / curriculum / embeddings) map to `null` —
 * they cost us money but don't deduct from a user's wallet, so they
 * affect total spend but not the per-token rate calculation.
 */

import { SOURCE_MODULES } from "./source-modules.js";

export type BilledFeature =
  | "cv_analysis"
  | "speech_session"
  | "work_simulation"
  | "ai_interview"
  | "cv_builder_suggestion"
  | "cv_builder_script_generation";

/** Display name for the feature in dashboards. */
export const FEATURE_LABELS: Record<BilledFeature, string> = {
  cv_analysis: "CV analysis",
  speech_session: "Speech coaching",
  work_simulation: "Work simulation",
  ai_interview: "AI interview",
  cv_builder_suggestion: "CV builder suggestion",
  cv_builder_script_generation: "CV builder script",
};

/** Integer Thorne tokens charged per single use. */
export const TOKENS_PER_USE: Record<BilledFeature, number> = {
  cv_analysis: 1,
  speech_session: 2,
  work_simulation: 4,
  ai_interview: 2,
  cv_builder_suggestion: 0,
  cv_builder_script_generation: 0,
};

/**
 * source_module slug → billed feature (or null when unbilled — admin /
 * curriculum / embeddings cost us money but no user wallet is debited).
 */
export const SOURCE_MODULE_TO_FEATURE: Record<string, BilledFeature | null> = {
  // AI Interview product
  [SOURCE_MODULES.INTERVIEW_VOICE_ELEVENLABS_AGENT]: "ai_interview",
  [SOURCE_MODULES.INTERVIEW_SCORING]: "ai_interview",

  // Work simulation
  [SOURCE_MODULES.WORK_SIM_AGENT_STRUCTURED]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_SCENE_INTERACTION_LLM]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_SCENE_INTERACTION_HINTS]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_SCENE_INTERACTION_CONTEXT]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_SCENE_INTERACTION_SCORING_LIVE]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_SCENE_INTERACTION_HINTS_LIVE]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_SCENE_CHOICE_LLM]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_SCENE_CLASSIFY_LLM]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_SCENE_DESCRIPTION_LLM]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_SCENE_PLANNING_LLM]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_SCENE_IMAGE_SEARCH]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_VOICE_LIVEKIT_WEBRTC]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_VOICE_DEEPGRAM_STT]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_VOICE_OPENAI_CHAT]: "work_simulation",
  [SOURCE_MODULES.WORK_SIM_VOICE_ELEVENLABS_TTS]: "work_simulation",

  // Speech coaching
  [SOURCE_MODULES.SPEECH_COACH]: "speech_session",
  [SOURCE_MODULES.SPEECH_STRUCTURE]: "speech_session",

  // CV builder
  [SOURCE_MODULES.CV_BUILDER_SUGGEST]: "cv_builder_suggestion",
  [SOURCE_MODULES.CV_BUILDER_SCRIPT_GENERATION]: "cv_builder_script_generation",

  // Unbilled (admin / curriculum / embeddings) — we eat the cost
  [SOURCE_MODULES.CURRICULUM_LESSON]: null,
  [SOURCE_MODULES.CURRICULUM_QUIZ]: null,
  [SOURCE_MODULES.CURRICULUM_IMAGE_GEN]: null,
  [SOURCE_MODULES.CURRICULUM_AI_EDIT_ELEMENT]: null,
  [SOURCE_MODULES.CURRICULUM_AI_EDIT_INLINE]: null,
  [SOURCE_MODULES.EMBEDDING_CURRICULUM_SEARCH]: null,
};

/** O(1) lookup. Returns null for unmapped (unbilled / unknown) slugs. */
export function featureForSourceModule(
  sourceModule: string | null | undefined,
): BilledFeature | null {
  if (!sourceModule) return null;
  return SOURCE_MODULE_TO_FEATURE[sourceModule] ?? null;
}
