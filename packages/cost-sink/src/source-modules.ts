/**
 * Canonical taxonomy of `source_module` slugs written into CostEvent.
 *
 * Granular intentionally — the admin dashboard's "by module" breakdown
 * answers the "what feature is this user spending on?" question. Adding
 * a new call site? Add a slug here so the slug-set is exhaustive and
 * dashboards can pre-populate filter options.
 *
 * Slugs are lowercase, dot-separated, [feature].[sub-feature].[component].
 */
export const SOURCE_MODULES = {
  // Interview product
  INTERVIEW_VOICE_ELEVENLABS_AGENT: "interview.voice.elevenlabs_agent",
  INTERVIEW_SCORING: "interview.scoring",

  // Work-simulation product — Mastra agents per scene type
  WORK_SIM_AGENT_STRUCTURED: "work_sim.agent.structured",
  WORK_SIM_SCENE_INTERACTION_LLM: "work_sim.scene.interaction.llm",
  WORK_SIM_SCENE_INTERACTION_HINTS: "work_sim.scene.interaction.hints",
  WORK_SIM_SCENE_INTERACTION_CONTEXT: "work_sim.scene.interaction.context",
  WORK_SIM_SCENE_INTERACTION_SCORING_LIVE: "work_sim.scene.interaction.scoring_live",
  WORK_SIM_SCENE_INTERACTION_HINTS_LIVE: "work_sim.scene.interaction.hints_live",
  WORK_SIM_SCENE_CHOICE_LLM: "work_sim.scene.choice.llm",
  WORK_SIM_SCENE_CLASSIFY_LLM: "work_sim.scene.classify.llm",
  WORK_SIM_SCENE_DESCRIPTION_LLM: "work_sim.scene.description.llm",
  WORK_SIM_SCENE_PLANNING_LLM: "work_sim.scene.planning.llm",
  WORK_SIM_SCENE_IMAGE_SEARCH: "work_sim.scene.image_search",

  // Work-simulation voice (LiveKit-hosted Python agent)
  WORK_SIM_VOICE_LIVEKIT_WEBRTC: "work_sim.voice.livekit_webrtc",
  WORK_SIM_VOICE_DEEPGRAM_STT: "work_sim.voice.deepgram_stt",
  WORK_SIM_VOICE_OPENAI_CHAT: "work_sim.voice.openai_chat",
  WORK_SIM_VOICE_ELEVENLABS_TTS: "work_sim.voice.elevenlabs_tts",

  // Curriculum product
  CURRICULUM_LESSON: "curriculum.lesson",
  CURRICULUM_QUIZ: "curriculum.quiz",
  CURRICULUM_IMAGE_GEN: "curriculum.image_gen",
  CURRICULUM_AI_EDIT_ELEMENT: "curriculum.ai_edit.element",
  CURRICULUM_AI_EDIT_INLINE: "curriculum.ai_edit.inline",

  // Embeddings (semantic search backbone)
  EMBEDDING_CURRICULUM_SEARCH: "embedding.curriculum_search",

  // Speech coaching
  SPEECH_COACH: "speech.coach",
  SPEECH_STRUCTURE: "speech.structure",

  // CV builder
  CV_BUILDER_SUGGEST: "cv.builder.suggest",
  // Reserved for the script-generation flow (CV builder → "Generate
  // narration script"). Not emitted today — feature ships behind credits
  // taxonomy in apps/web/src/lib/credits/plans.ts. Reserving the slug
  // here means SOURCE_MODULE_TO_FEATURE already has the mapping when
  // the call site lands; otherwise events would silently fall through
  // to `null` and miss the cv_builder_script_generation rollup.
  CV_BUILDER_SCRIPT_GENERATION: "cv.builder.script_generation",

} as const;

export type SourceModule = (typeof SOURCE_MODULES)[keyof typeof SOURCE_MODULES];

/** Service-type bucket used by the admin dashboard's "service breakdown" view. */
export type ServiceType =
  | "llm"
  | "voice"
  | "tts"
  | "stt"
  | "webrtc"
  | "embedding"
  | "image_gen"
  | "api";

/** Billing axis. */
export type UnitType =
  | "input_tokens"
  | "output_tokens"
  | "total_tokens"
  | "characters"
  | "seconds"
  | "minutes"
  | "requests"
  | "images"
  | "bytes";

/** Runtime allowlist of UnitType values. Keep in sync with the type above. */
export const UNIT_TYPES: readonly UnitType[] = [
  "input_tokens",
  "output_tokens",
  "total_tokens",
  "characters",
  "seconds",
  "minutes",
  "requests",
  "images",
  "bytes",
] as const;

const UNIT_TYPE_SET = new Set<string>(UNIT_TYPES);

/**
 * Type guard for UnitType. Used at boundaries where the upstream value
 * is typed as `string` (e.g. @thorneai/logger emits LoggerCostEvent with
 * unitPrimaryType: string) so we can validate before accepting into the
 * stricter union here.
 */
export function isUnitType(value: unknown): value is UnitType {
  return typeof value === "string" && UNIT_TYPE_SET.has(value);
}
