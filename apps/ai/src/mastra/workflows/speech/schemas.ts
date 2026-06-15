import { z } from "zod";

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

export const slideSchema = z.object({
  slide_number: z.number(),
  title: z.string(),
  text: z.string(),
});

export type SlideContent = z.infer<typeof slideSchema>;

export const slideTimestampSchema = z.object({
  slide_number: z.number(),
  offset_ms: z.number(),
});

export type SlideTimestamp = z.infer<typeof slideTimestampSchema>;

export const speechWorkflowInputSchema = z.object({
  sessionId: z.string(),
  audioFileKey: z.string(),
  transcriptFileKey: z.string().nullable().optional(),
  slideFileKey: z.string().nullable().optional(),
  slideContent: z.array(slideSchema).nullable().optional(),
  slideTimestamps: z.array(slideTimestampSchema).nullable().optional(),
  userId: z.string(),
  organizationId: z.string().nullable().optional(),
  cluster: z.string().nullable().optional(),
  jobRole: z.string().nullable().optional(),
  script: z.string().nullable().optional(),
});

export type SpeechWorkflowInput = z.infer<typeof speechWorkflowInputSchema>;

// ---------------------------------------------------------------------------
// Feature payload (mirrors Python FeaturesPayload)
// ---------------------------------------------------------------------------

export const audioFeatureSummarySchema = z.object({
  duration_s: z.number(),
  rms_mean: z.number(),
  rms_std: z.number().nullable().optional(),
  pitch_semitone_mean: z.number().nullable().optional(),
  pitch_semitone_range: z.number().nullable().optional(),
  voiced_ratio: z.number().nullable().optional(),
  loudness_mean: z.number().nullable().optional(),
  loudness_std: z.number().nullable().optional(),
  spectral_flux_mean: z.number().nullable().optional(),
  spectral_flux_std: z.number().nullable().optional(),
  clipping_ratio: z.number(),
  jitter_local: z.number().nullable().optional(),
  shimmer_local: z.number().nullable().optional(),
  hnr: z.number().nullable().optional(),
});

export const loudnessMetricsSchema = z.object({
  lufs_integrated: z.number().nullable().optional(),
  lufs_short_term_mean: z.number().nullable().optional(),
  loudness_range: z.number().nullable().optional(),
  sample_rate: z.number().nullable().optional(),
});

export const vadSegmentSchema = z.object({
  start: z.number(),
  end: z.number(),
  duration: z.number(),
});

export const longPauseSchema = z.object({
  start: z.number(),
  end: z.number(),
  gap: z.number(),
});

export const fillerBurstSchema = z.object({
  start: z.number(),
  end: z.number(),
  count: z.number(),
});

export const parselmouthMetricsSchema = z.object({
  sample_rate: z.number().nullable().optional(),
  jitter_local: z.number().nullable().optional(),
  shimmer_local: z.number().nullable().optional(),
  hnr_db: z.number().nullable().optional(),
  voiced_frame_ratio: z.number().nullable().optional(),
  f1_mean_hz: z.number().nullable().optional(),
  f1_std_hz: z.number().nullable().optional(),
  f2_mean_hz: z.number().nullable().optional(),
  f2_std_hz: z.number().nullable().optional(),
  f3_mean_hz: z.number().nullable().optional(),
  f3_std_hz: z.number().nullable().optional(),
});

export const featuresPayloadSchema = z.object({
  wpm: z.number(),
  filler_bursts: z.array(fillerBurstSchema).default([]),
  long_pauses: z.array(longPauseSchema).default([]),
  opensmile: audioFeatureSummarySchema,
  librosa: audioFeatureSummarySchema,
  vad: z.array(vadSegmentSchema).default([]),
  loudness: loudnessMetricsSchema.nullable().optional(),
  parselmouth: parselmouthMetricsSchema.nullable().optional(),
});

export type FeaturesPayload = z.infer<typeof featuresPayloadSchema>;

// ---------------------------------------------------------------------------
// Structure + Fillers (LLM output)
// ---------------------------------------------------------------------------

export const transitionCueSchema = z.object({
  at: z.number(),
  note: z.string(),
});

export const structureInsightsSchema = z.object({
  opening_summary: z.string(),
  transitions: z.array(transitionCueSchema).default([]),
  ending_summary: z.string(),
  overall_structure: z.string(),
  filler_commentary: z.string(),
});

export const fillerOccurrenceSchema = z.object({
  start: z.number(),
  end: z.number(),
  word: z.string(),
  confidence: z.number().nullable().optional(),
});

export const fillerAnalysisSchema = z.object({
  total_count: z.number(),
  rate_per_min: z.number(),
  occurrences: z.array(fillerOccurrenceSchema).default([]),
  bursts: z.array(fillerBurstSchema).default([]),
});

export const structureResponseSchema = z.object({
  structure: structureInsightsSchema,
  fillers: fillerAnalysisSchema,
});

export type StructureResponse = z.infer<typeof structureResponseSchema>;

// ---------------------------------------------------------------------------
// Coach Report (LLM output)
// ---------------------------------------------------------------------------

export const scoreItemSchema = z.object({
  name: z.string(),
  score: z.number(),
  rationale: z.string().nullable().optional(),
});

export const issueSchema = z.object({
  dimension: z.string(),
  what_happened: z.string(),
  when: z.string().nullable().optional(),
  why_it_matters: z.string(),
  how_to_fix: z.string(),
  drill: z.string(),
  severity: z.string(),
});

export const momentSchema = z.object({
  start: z.number(),
  end: z.number(),
  note: z.string(),
});

export const rewriteSuggestionSchema = z.object({
  start: z.number(),
  end: z.number(),
  original: z.string(),
  improved: z.string(),
});

export const targetsSchema = z.object({
  pace_wpm: z.number().nullable().optional(),
  filler_rate_per_min: z.number().nullable().optional(),
  loudness_lufs: z.number().nullable().optional(),
});

export const vocabularyRecommendationSchema = z.object({
  original: z.string(),
  suggested: z.string(),
  reason: z.string(),
});

export const pronunciationErrorSchema = z.object({
  word: z.string(),
  start: z.number(),
  end: z.number(),
  probability: z.number(),
});

export type PronunciationError = z.infer<typeof pronunciationErrorSchema>;

export const pronunciationDrillSchema = z.object({
  word: z.string(),
  ipa: z.string(),
  practice_phrases: z.array(z.string()).default([]),
  tip: z.string(),
});

export type PronunciationDrill = z.infer<typeof pronunciationDrillSchema>;

export const slideFeedbackSchema = z.object({
  slide_number: z.number(),
  coverage_note: z.string(),
  pacing_note: z.string(),
});

export type SlideFeedback = z.infer<typeof slideFeedbackSchema>;

export const coachReportSchema = z.object({
  summary: z.string(),
  scorecard: z.array(scoreItemSchema).default([]),
  issues: z.array(issueSchema).default([]),
  top_moments: z.array(momentSchema).default([]),
  rewrites: z.array(rewriteSuggestionSchema).default([]),
  drills: z.array(z.string()).default([]),
  targets: targetsSchema.nullable().optional(),
  vocabulary_recommendations: z.array(vocabularyRecommendationSchema).default([]),
  pronunciation_drills: z.array(pronunciationDrillSchema).default([]),
  slide_coverage_score: z.number().nullable().optional(),
  slide_feedback: z.array(slideFeedbackSchema).nullable().optional(),
});

export type CoachReport = z.infer<typeof coachReportSchema>;
