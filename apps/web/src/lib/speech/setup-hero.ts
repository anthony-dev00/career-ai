import { prisma } from "@/lib/prisma";
import type { SpeechSetupHeroSummary } from "./setup-hero-types";
import {
  formatSpeechHeroDuration,
  formatSpeechHeroFeedback,
  formatSpeechHeroFocus,
  formatSpeechHeroHistory,
} from "./setup-hero-utils";

export async function getSpeechSetupHeroSummary(
  userId: string,
): Promise<SpeechSetupHeroSummary> {
  const [sessionCount, latestSession, durationAggregate] = await Promise.all([
    prisma.speechCoachSession.count({ where: { userId } }),
    prisma.speechCoachSession.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        cluster: true,
        jobRole: true,
        speechCoachAnalysis: {
          select: { id: true },
        },
      },
    }),
    prisma.speechCoachSession.aggregate({
      where: {
        userId,
        duration: { not: null },
      },
      _avg: { duration: true },
    }),
  ]);

  return {
    metrics: [
      {
        label: "Session",
        value: formatSpeechHeroDuration(durationAggregate._avg.duration),
      },
      {
        label: "Focus",
        value: formatSpeechHeroFocus(
          latestSession?.jobRole ?? null,
          latestSession?.cluster ?? null,
        ),
      },
      {
        label: "Feedback",
        value: formatSpeechHeroFeedback(Boolean(latestSession?.speechCoachAnalysis)),
      },
      {
        label: "History",
        value: formatSpeechHeroHistory(sessionCount),
      },
    ],
  };
}
