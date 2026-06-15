import { redirect } from "next/navigation";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth/server";
import { safeReturnTo } from "@/lib/utils";
import { type PartialCVAnalysisResponse, type AnalysisStatus } from "@/types/cv";
import ClientResultsViewer from "./ClientResultsViewer";

interface CVResultsPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function getCompletedAnalysis(sessionId: string, userId: string) {
  try {
    const session = await prisma.cVAnalysisSession.findFirst({
      where: { id: sessionId, userId, status: "completed" },
      include: { analysis: true },
    });
    if (!session) return null;
    const analysisData = session.analysis;
    if (!analysisData) return { session, analysis: null };
    return {
      session,
      analysis: analysisData.analysisData as PartialCVAnalysisResponse,
    };
  } catch (error) {
    logger.error({ error: String(error) }, "Error fetching completed analysis");
    return null;
  }
}

export default async function CVResultsPage({
  params,
  searchParams,
}: CVResultsPageProps) {
  const { id } = await params;
  const sParams = await searchParams;
  const returnTo = safeReturnTo(
    typeof sParams.returnTo === "string" ? sParams.returnTo : null,
  );
  const curriculumClassId =
    typeof sParams.curriculumClassId === "string"
      ? sParams.curriculumClassId
      : typeof sParams.classId === "string"
        ? sParams.classId
        : null;
  const curriculumLessonId =
    typeof sParams.curriculumLessonId === "string"
      ? sParams.curriculumLessonId
      : typeof sParams.fromLesson === "string"
        ? sParams.fromLesson
        : null;
  const tab = typeof sParams.tab === "string" ? sParams.tab : "summary";

  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const result = await getCompletedAnalysis(id, session.user.id);
  if (!result) {
    redirect(`/cv/${id}`);
  }
  const { session: analysisSession, analysis } = result;

  // Sibling sessions for delta + momentum calculation
  const siblings = await prisma.cVAnalysisSession.findMany({
    where: {
      userId: session.user.id,
      status: "completed",
      id: { not: id },
    },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { analysis: { select: { overallScore: true } } },
  });
  const siblingScores = siblings
    .map((s) => s.analysis?.overallScore ?? null)
    .filter((v): v is number => typeof v === "number");
  const siblingMean =
    siblingScores.length > 0
      ? siblingScores.reduce((sum, v) => sum + v, 0) / siblingScores.length
      : null;
  const siblingBest = siblingScores.length > 0 ? Math.max(...siblingScores) : null;
  const isFirstRun = siblingScores.length === 0;
  const overallScore = analysisSession.analysis?.overallScore ?? null;
  const delta =
    overallScore !== null && siblingMean !== null
      ? Math.round(overallScore - siblingMean)
      : null;
  const isPersonalBest =
    overallScore !== null && (siblingBest === null || overallScore > siblingBest);

  // Momentum stats: streak (calendar days with a run in last 7) + runs this week
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const allDates: Date[] = [
    analysisSession.createdAt,
    ...siblings.map((s) => s.createdAt),
  ];
  const inWeek = allDates.filter((d) => d.getTime() >= weekAgo.getTime());
  const distinctDays = new Set(
    inWeek.map((d) => d.toISOString().slice(0, 10)),
  ).size;
  const momentum = {
    streakDays: distinctDays,
    runsThisWeek: inWeek.length,
    totalRuns: 1 + siblings.length,
  };

  return (
    <ClientResultsViewer
      analysisData={(analysis ?? {}) as PartialCVAnalysisResponse}
      sessionId={analysisSession.id}
      overallScore={overallScore}
      siblingDelta={delta}
      isFirstRun={isFirstRun}
      momentum={momentum}
      isPersonalBest={isPersonalBest}
      sessionInfo={{
        fileName: analysisSession.fileName,
        fileSize: analysisSession.fileSize ?? null,
        userId: analysisSession.userId,
        createdAt: analysisSession.createdAt.toISOString(),
        updatedAt: analysisSession.updatedAt.toISOString(),
        completedAt: analysisSession.completedAt?.toISOString(),
        status: analysisSession.status as AnalysisStatus,
      }}
      tab={tab}
      returnTo={returnTo}
      curriculumClassId={curriculumClassId}
      curriculumLessonId={curriculumLessonId}
    />
  );
}
