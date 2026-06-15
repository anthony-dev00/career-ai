import {
  categoryFromScore,
  toneHex,
  formatDate,
} from "@/components/cv/session/results/cv-report/helpers";
import type { Category } from "@/components/cv/session/results/cv-report/helpers";

export { categoryFromScore, toneHex, formatDate };
export type { Category };

export function emojiForReaction(
  score: number | null,
  isPersonalBest: boolean,
  isFirstRun: boolean,
  delta: number | null,
): string {
  if (score === null) return "";
  if (isPersonalBest && !isFirstRun) return "🎉";
  if (isFirstRun) return "🚀";
  if (score >= 85) return "🔥";
  if (score >= 70) return "💪";
  if (score >= 45) return "📈";
  if (delta !== null && delta >= 5) return "📈";
  return "🎯";
}

export function formatMillis(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  if (minutes === 0) return `${seconds}s`;
  if (minutes < 60) {
    return `${minutes}m ${seconds.toString().padStart(2, "0")}s`;
  }
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `${hours}h ${remainingMinutes}m`;
}
