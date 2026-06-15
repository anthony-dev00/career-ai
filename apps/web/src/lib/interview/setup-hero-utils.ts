import type { InterviewRole } from "@thorneai/db";

const MINUTE_IN_MS = 60_000;

export function formatInterviewHeroDuration(durationMs: number | null): string {
  if (durationMs === null) {
    return "Not started";
  }

  const roundedMinutes = Math.max(1, Math.round(durationMs / MINUTE_IN_MS));
  return `~${roundedMinutes} min`;
}

export function formatInterviewHeroPromptCount(promptCount: number): string {
  if (promptCount <= 0) {
    return "No prompts yet";
  }

  return `${promptCount} ${promptCount === 1 ? "prompt" : "prompts"}`;
}

export function formatInterviewHeroFeedback(scoreCount: number): string {
  return scoreCount > 0 ? "Instant" : "After session";
}

export function formatInterviewHeroHistory(sessionCount: number): string {
  return `${sessionCount} ${sessionCount === 1 ? "past session" : "past sessions"}`;
}

export function countInterviewQuestionPrompts(
  scores: Array<{ question: string | null }>,
  transcripts: Array<{ role: InterviewRole }>,
): number {
  if (scores.length > 0) {
    return scores.filter((score) => score.question?.trim()).length;
  }

  return transcripts.filter((transcript) => transcript.role === "ai").length;
}
