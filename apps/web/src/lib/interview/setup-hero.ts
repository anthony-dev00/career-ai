import { InterviewStatus } from "@thorneai/db";

import { prisma } from "@/lib/prisma";
import type { InterviewSetupHeroSummary } from "./setup-hero-types";
import {
  countInterviewQuestionPrompts,
  formatInterviewHeroDuration,
  formatInterviewHeroFeedback,
  formatInterviewHeroHistory,
  formatInterviewHeroPromptCount,
} from "./setup-hero-utils";

export async function getInterviewSetupHeroSummary(
  userId: string,
): Promise<InterviewSetupHeroSummary> {
  const [sessionCount, latestSession, completedSessions] = await Promise.all([
    prisma.interviewSession.count({ where: { userId } }),
    prisma.interviewSession.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        scores: {
          select: { question: true },
          orderBy: { createdAt: "asc" },
        },
        transcripts: {
          select: { role: true },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    prisma.interviewSession.findMany({
      where: {
        userId,
        status: InterviewStatus.completed,
        startedAt: { not: null },
        endedAt: { not: null },
      },
      select: {
        startedAt: true,
        endedAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  const completedDurations = completedSessions
    .map((session) =>
      session.startedAt && session.endedAt
        ? Math.max(0, session.endedAt.getTime() - session.startedAt.getTime())
        : null,
    )
    .filter((duration): duration is number => duration !== null);
  const averageDurationMs =
    completedDurations.length > 0
      ? completedDurations.reduce((sum, duration) => sum + duration, 0) /
        completedDurations.length
      : null;
  const promptCount = latestSession
    ? countInterviewQuestionPrompts(
        latestSession.scores,
        latestSession.transcripts,
      )
    : 0;

  return {
    metrics: [
      {
        label: "Session",
        value: formatInterviewHeroDuration(averageDurationMs),
      },
      {
        label: "Tailored",
        value: formatInterviewHeroPromptCount(promptCount),
      },
      {
        label: "Feedback",
        value: formatInterviewHeroFeedback(latestSession?.scores.length ?? 0),
      },
      {
        label: "History",
        value: formatInterviewHeroHistory(sessionCount),
      },
    ],
  };
}
