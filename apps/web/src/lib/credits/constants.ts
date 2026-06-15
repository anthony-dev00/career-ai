/** Default daily session limits per module (configurable per org and per member) */
export const DEFAULT_DAILY_SESSION_LIMITS: Record<string, number> = {
  cv_analysis: 8,
  speech_session: 15,
  ai_interview: 8,
  work_simulation: 8,
  cv_builder_suggestion: 50,
  total: 30,
};

/** Map feature keys to Prisma model names for session-based rate limit counting */
export const SESSION_TABLE_MAP: Record<string, string> = {
  cv_analysis: "cVAnalysisSession",
  speech_session: "speechCoachSession",
  ai_interview: "interviewSession",
  work_simulation: "simulationSession",
};

/** Features that track rate limits via CreditTransaction instead of session tables */
export const TRANSACTION_RATE_LIMIT_FEATURES = new Set([
  "cv_builder_suggestion",
]);

export function isRateLimitedFeature(featureKey: string): boolean {
  return featureKey in SESSION_TABLE_MAP || TRANSACTION_RATE_LIMIT_FEATURES.has(featureKey);
}
