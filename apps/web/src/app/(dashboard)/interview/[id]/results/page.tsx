import { notFound, redirect } from "next/navigation";

import { InterviewStatus } from "@thorneai/db";

import { getServerSession } from "@/lib/auth/server";
import { safeReturnTo } from "@/lib/utils";
import {
  computeOverallAverage,
  computeScoreAverages,
  computeSnapshotAverage,
} from "@/lib/interview-metrics";
import { prisma } from "@/lib/prisma";
import {
  COMMENT_KEY,
  DIMENSION_ORDER,
  InterviewScoutReport,
  type PerQuestionRow,
  type TranscriptTurn,
  type DimensionComments,
} from "@/components/interview/session/results/interview-report";

export const dynamic = "force-dynamic";

export default async function InterviewResultsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawParams = await params;
  const id = Array.isArray(rawParams.id) ? rawParams.id[0] : rawParams.id;
  const sParams = await searchParams;

  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const interview = await prisma.interviewSession.findFirst({
    where: { id, userId: session.user.id },
    include: {
      scores: { orderBy: { createdAt: "asc" } },
      transcripts: { orderBy: { createdAt: "asc" } },
      _count: {
        select: { transcripts: true, webhookEvents: true, scores: true },
      },
    },
  });

  if (!interview) {
    notFound();
  }

  // Aggregates
  const averages = computeScoreAverages(interview.scores);
  const overallAverage = computeOverallAverage(averages);
  const latestScore = interview.scores[interview.scores.length - 1] ?? null;
  const latestAverage = latestScore ? computeSnapshotAverage(latestScore) : null;
  const hasScores = interview.scores.length > 0;
  const waitingForCompletion =
    interview.status === InterviewStatus.created && !hasScores;
  const prematureExit =
    !hasScores && interview.status !== InterviewStatus.created;

  // Sibling sessions for delta + personal best + momentum
  const siblings = await prisma.interviewSession.findMany({
    where: { userId: session.user.id, id: { not: id } },
    include: { scores: true },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  const siblingAverages = siblings
    .map((s) =>
      s.scores.length > 0
        ? computeOverallAverage(computeScoreAverages(s.scores))
        : null,
    )
    .filter((v): v is number => v !== null);
  const siblingMean =
    siblingAverages.length > 0
      ? siblingAverages.reduce((sum, v) => sum + v, 0) / siblingAverages.length
      : null;
  const siblingBest =
    siblingAverages.length > 0 ? Math.max(...siblingAverages) : null;
  const isFirstRun = siblingAverages.length === 0;
  const delta =
    overallAverage !== null && siblingMean !== null
      ? Math.round(overallAverage - siblingMean)
      : null;
  const isPersonalBest =
    overallAverage !== null && (siblingBest === null || overallAverage > siblingBest);

  // Momentum
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const allDates: Date[] = [
    interview.createdAt,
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

  // Duration + billing
  const durationMs =
    interview.startedAt && interview.endedAt
      ? Math.max(0, interview.endedAt.getTime() - interview.startedAt.getTime())
      : null;
  const billingMeta =
    ((interview.metadata as Record<string, unknown> | null)?.billing as
      | Record<string, unknown>
      | null)?.aiInterview as Record<string, unknown> | null;
  const billedTokens =
    typeof billingMeta?.tokens === "number"
      ? (billingMeta.tokens as number)
      : durationMs !== null
        ? Math.floor(durationMs / 30000)
        : null;

  // Talk balance + answer length
  const totalChars = interview.transcripts.reduce(
    (sum, t) => sum + t.text.length,
    0,
  );
  const userChars = interview.transcripts
    .filter((t) => t.role === "user")
    .reduce((sum, t) => sum + t.text.length, 0);
  const talkRatio =
    totalChars > 0 ? Math.round((userChars / totalChars) * 100) : null;
  const avgAnswerChars =
    interview.scores.length > 0
      ? Math.round(
          interview.scores.reduce((sum, s) => sum + (s.answer?.length ?? 0), 0) /
            interview.scores.length,
        )
      : null;

  const cluster =
    typeof (interview.metadata as Record<string, unknown> | null)?.cluster === "string"
      ? ((interview.metadata as Record<string, unknown>).cluster as string)
      : null;
  const role =
    typeof (interview.metadata as Record<string, unknown> | null)?.role === "string"
      ? ((interview.metadata as Record<string, unknown>).role as string)
      : null;

  // Per-question rows
  const perQuestion: PerQuestionRow[] = interview.scores.map((score, idx) => {
    const snapshotAvg = computeSnapshotAverage(score);
    const details = DIMENSION_ORDER.map((field) => {
      const rec = score as unknown as Record<string, unknown>;
      const value = typeof rec[field] === "number" ? (rec[field] as number) : null;
      const commentRaw = rec[COMMENT_KEY[field]];
      const comment =
        typeof commentRaw === "string" ? commentRaw.trim() : "";
      return {
        field,
        score: value,
        comment: comment.length > 0 ? comment : null,
      };
    });
    return {
      id: score.id,
      index: idx + 1,
      question: score.question,
      answer: score.answer,
      createdAt: score.createdAt,
      snapshotAvg,
      details,
    };
  });

  // Dimension-level coach comments aggregated across questions
  const dimensionComments: DimensionComments = {};
  for (const field of DIMENSION_ORDER) {
    const collected = interview.scores
      .map((s) => {
        const rec = s as unknown as Record<string, unknown>;
        const raw = rec[COMMENT_KEY[field]];
        return typeof raw === "string" ? raw.trim() : "";
      })
      .filter((c) => c.length > 0);
    if (collected.length > 0) dimensionComments[field] = collected;
  }

  // Transcripts
  const transcripts: TranscriptTurn[] = interview.transcripts.map((t) => ({
    id: t.id,
    role: t.role as "user" | "ai" | "system",
    text: t.text,
    createdAt: t.createdAt,
  }));

  const curriculumClassId =
    typeof sParams.curriculumClassId === "string" ? sParams.curriculumClassId : null;
  const curriculumLessonId =
    typeof sParams.curriculumLessonId === "string" ? sParams.curriculumLessonId : null;
  void safeReturnTo(typeof sParams.returnTo === "string" ? sParams.returnTo : null);

  return (
    <InterviewScoutReport
      sessionId={interview.id}
      status={String(interview.status)}
      hasScores={hasScores}
      waitingForCompletion={waitingForCompletion}
      prematureExit={prematureExit}
      overallAverage={overallAverage}
      latestAverage={latestAverage}
      averages={averages}
      siblingDelta={delta}
      isFirstRun={isFirstRun}
      isPersonalBest={isPersonalBest}
      momentum={momentum}
      durationMs={durationMs}
      talkRatio={talkRatio}
      avgAnswerChars={avgAnswerChars}
      cluster={cluster}
      role={role}
      createdAt={interview.createdAt.toISOString()}
      perQuestion={perQuestion}
      transcripts={transcripts}
      dimensionComments={dimensionComments}
      raw={{
        conversationId: interview.conversationId ?? null,
        agentId: interview.agentId ?? null,
        organizationId: interview.organizationId ?? null,
        userId: interview.userId,
        updatedAt: interview.updatedAt.toISOString(),
        startedAt: interview.startedAt ? interview.startedAt.toISOString() : null,
        endedAt: interview.endedAt ? interview.endedAt.toISOString() : null,
        webhookEvents: interview._count.webhookEvents,
        transcriptCount: interview._count.transcripts,
        scoreCount: interview._count.scores,
        metadata:
          interview.metadata && typeof interview.metadata === "object"
            ? (interview.metadata as Record<string, unknown>)
            : null,
        billedTokens,
      }}
      curriculumClassId={curriculumClassId}
      curriculumLessonId={curriculumLessonId}
    />
  );
}
