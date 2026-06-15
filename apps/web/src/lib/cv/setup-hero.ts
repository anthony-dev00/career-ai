import { CV_BUILDER_SECTION_IDS } from "@thorneai/types/cv";

import { prisma } from "@/lib/prisma";
import type {
  CVAnalysisSetupHeroSummary,
  CVBuilderSetupHeroSummary,
} from "./setup-hero-types";
import {
  formatCVAnalysisHeroFeedback,
  formatCVAnalysisHeroScore,
  formatCVAnalysisHeroTarget,
  formatCVAnalysisHeroUploads,
  formatCVBuilderHeroCount,
  formatCVBuilderHeroHistory,
  formatCVBuilderHeroLatest,
  formatCVBuilderHeroSections,
} from "./setup-hero-utils";

export async function getCVAnalysisSetupHeroSummary(
  userId: string,
): Promise<CVAnalysisSetupHeroSummary> {
  const [sessionCount, completedCount, latestSession, scoreAggregate] =
    await Promise.all([
      prisma.cVAnalysisSession.count({ where: { userId } }),
      prisma.cVAnalysisSession.count({
        where: { userId, status: "completed" },
      }),
      prisma.cVAnalysisSession.findFirst({
        where: { userId },
        orderBy: { createdAt: "desc" },
        select: { targetRole: true },
      }),
      prisma.cVAnalysisData.aggregate({
        where: {
          overallScore: { not: null },
          session: { userId, status: "completed" },
        },
        _avg: { overallScore: true },
      }),
    ]);

  return {
    metrics: [
      {
        label: "Uploads",
        value: formatCVAnalysisHeroUploads(sessionCount),
      },
      {
        label: "Score",
        value: formatCVAnalysisHeroScore(scoreAggregate._avg.overallScore),
      },
      {
        label: "Feedback",
        value: formatCVAnalysisHeroFeedback(completedCount),
      },
      {
        label: "Target",
        value: formatCVAnalysisHeroTarget(latestSession?.targetRole ?? null),
      },
    ],
  };
}

export async function getCVBuilderSetupHeroSummary(
  userId: string,
): Promise<CVBuilderSetupHeroSummary> {
  const [draftCount, latestDraft] = await Promise.all([
    prisma.cVBuilderDraft.count({
      where: { userId },
    }),
    prisma.cVBuilderDraft.findFirst({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      select: { title: true },
    }),
  ]);

  return {
    metrics: [
      {
        label: "Drafts",
        value: formatCVBuilderHeroCount(draftCount),
      },
      {
        label: "Latest",
        value: formatCVBuilderHeroLatest(latestDraft?.title ?? null),
      },
      {
        label: "Builder",
        value: formatCVBuilderHeroSections(CV_BUILDER_SECTION_IDS.length),
      },
      {
        label: "History",
        value: formatCVBuilderHeroHistory(draftCount),
      },
    ],
  };
}
