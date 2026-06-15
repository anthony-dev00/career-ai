export function formatSpeechHeroDuration(durationSeconds: number | null): string {
  if (durationSeconds === null) {
    return "Not started";
  }

  const roundedMinutes = Math.max(1, Math.round(durationSeconds / 60));
  return `~${roundedMinutes} min`;
}

export function formatSpeechHeroFeedback(hasAnalysis: boolean): string {
  return hasAnalysis ? "Ready" : "After recording";
}

export function formatSpeechHeroFocus(
  jobRole: string | null,
  cluster: string | null,
): string {
  return jobRole?.trim() || cluster?.trim() || "Choose role";
}

export function formatSpeechHeroHistory(sessionCount: number): string {
  return `${sessionCount} ${sessionCount === 1 ? "session" : "sessions"}`;
}
