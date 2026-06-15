import { redirect } from "next/navigation";

import { CurriculumCompletionTrigger } from "@/components/curriculum/shared/CurriculumCompletionTrigger";
import { ReturnToLesson } from "@/components/curriculum/shared/ReturnToLesson";
import { logger } from "@/lib/logger";
import { getSignedR2Url, isR2Configured } from "@/lib/r2-client";
import { getMembershipForUser } from "@/lib/server/organizations";
import { getAuthenticatedUser, prisma } from "@/lib/server/speech-data";
import { safeReturnTo } from "@/lib/utils";
import type {
  FinalResult,
  AnalysisResult,
  SpeechAnalysisPayload,
} from "@/types/speech-analysis";
import SpeechResultsViewer from "./SpeechResultsViewer";

interface SpeechResultsPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function resolveTranscript(
  sessionTranscript: string | null,
  analysisData: unknown,
): string {
  if (sessionTranscript && sessionTranscript.trim().length > 0) {
    return sessionTranscript.trim();
  }
  if (analysisData && typeof analysisData === "object") {
    const raw = (analysisData as Record<string, unknown>).full_transcript;
    if (typeof raw === "string" && raw.trim().length > 0) {
      return raw.trim();
    }
  }
  return "";
}

function resolveFinalResult(payload: SpeechAnalysisPayload | null): FinalResult | null {
  if (!payload) return null;
  if (payload.result) return payload.result;
  // Payload may inline the FinalResult fields at the top level
  if (Array.isArray(payload.scorecard)) return payload as unknown as FinalResult;
  return null;
}

function resolveAnalysisMetrics(
  payload: SpeechAnalysisPayload | null,
): AnalysisResult | null {
  if (!payload) return null;
  if (payload.analysisResult) return payload.analysisResult;
  // Possibly inlined
  const slim: AnalysisResult = {
    wpm: payload.wpm,
    parselmouth: payload.parselmouth,
    vad_segments: payload.vad_segments,
    loudness: payload.loudness,
    opensmile_summary: payload.opensmile_summary,
    librosa_summary: payload.librosa_summary,
    filler_bursts: payload.filler_bursts,
    long_pauses: payload.long_pauses,
    fillers_llm: payload.fillers_llm,
    structure: payload.structure,
  };
  return slim;
}

function resolveOverallScore(payload: SpeechAnalysisPayload | null): number | null {
  const finalResult = resolveFinalResult(payload);
  if (!finalResult || !Array.isArray(finalResult.scorecard) || finalResult.scorecard.length === 0) {
    return null;
  }
  let validCount = 0;
  const total = finalResult.scorecard.reduce((sum, item) => {
    if (typeof item.score === "number") {
      validCount += 1;
      return sum + item.score;
    }
    return sum;
  }, 0);
  return validCount > 0 ? Math.round(total / validCount) : null;
}

export default async function SpeechResultsPage({
  params,
  searchParams,
}: SpeechResultsPageProps) {
  const { id: sessionId } = await params;
  const sParams = await searchParams;
  const fromLesson =
    typeof sParams.fromLesson === "string"
      ? sParams.fromLesson === "true" || sParams.fromLesson === "1"
      : false;
  const curriculumClassId =
    typeof sParams.curriculumClassId === "string" ? sParams.curriculumClassId : null;
  const curriculumLessonId =
    typeof sParams.curriculumLessonId === "string" ? sParams.curriculumLessonId : null;
  const returnTo = safeReturnTo(
    typeof sParams.returnTo === "string" ? sParams.returnTo : null,
  );
  const tab = typeof sParams.tab === "string" ? sParams.tab : "transcript";

  let user: Awaited<ReturnType<typeof getAuthenticatedUser>>;
  try {
    user = await getAuthenticatedUser();
  } catch {
    redirect("/auth/signin");
  }

  const membership = await getMembershipForUser(user.id);
  const session = await prisma.speechCoachSession.findFirst({
    where: {
      id: sessionId,
      userId: user.id,
      organizationId: membership.organizationId,
    },
    include: { speechCoachAnalysis: true },
  });

  if (!session) {
    redirect("/speech/history");
  }

  const analysisPayload = session.speechCoachAnalysis?.analysisData as SpeechAnalysisPayload | null;
  if (!analysisPayload) {
    redirect(`/speech/${sessionId}`);
  }

  const transcriptText = resolveTranscript(session.transcript, analysisPayload);
  const finalResult = resolveFinalResult(analysisPayload);
  const metrics = resolveAnalysisMetrics(analysisPayload);
  const overallScore = resolveOverallScore(analysisPayload);

  // Audio URL: the upload route stores `audioFileKey` (R2 path) but never
  // populated `audioFileUrl`. Derive a short-lived signed URL on demand.
  // Backwards-compat: if a legacy `audioFileUrl` was somehow stored, prefer it.
  let audioUrl: string | null = session.audioFileUrl ?? null;
  if (!audioUrl && session.audioFileKey && isR2Configured()) {
    try {
      audioUrl = await getSignedR2Url(session.audioFileKey, 3600);
    } catch (err) {
      logger.warn(
        { err: String(err), sessionId },
        "[speech/results] failed to sign R2 audio URL",
      );
    }
  }

  // Sibling sessions for delta
  const siblings = await prisma.speechCoachSession.findMany({
    where: {
      userId: user.id,
      id: { not: sessionId },
      speechCoachAnalysis: { isNot: null },
    },
    include: { speechCoachAnalysis: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  const siblingScores = siblings
    .map((s) => resolveOverallScore(s.speechCoachAnalysis?.analysisData as SpeechAnalysisPayload | null))
    .filter((v): v is number => typeof v === "number");
  const siblingMean =
    siblingScores.length > 0
      ? siblingScores.reduce((sum, v) => sum + v, 0) / siblingScores.length
      : null;
  const siblingBest =
    siblingScores.length > 0 ? Math.max(...siblingScores) : null;
  const siblingTimestamps = siblings.map((s) => s.createdAt.toISOString());
  const isFirstRun = siblingScores.length === 0;
  const delta =
    overallScore !== null && siblingMean !== null
      ? Math.round(overallScore - siblingMean)
      : null;

  return (
    <>
      <CurriculumCompletionTrigger
        toolSessionId={sessionId}
        toolType="SPEECH_COACH"
        score={overallScore}
        curriculumClassId={curriculumClassId}
        curriculumLessonId={curriculumLessonId}
      />
      <SpeechResultsViewer
        sessionId={sessionId}
        sessionMeta={{
          fileName: session.audioFileUrl ?? `session-${sessionId.slice(0, 6)}.wav`,
          createdAt: session.createdAt.toISOString(),
          endedAt: session.endedAt?.toISOString() ?? null,
          duration: session.duration ?? null,
          audioFormat: session.audioFormat,
          audioSize: session.audioSize,
          sampleRate: session.sampleRate,
          jobRole: session.jobRole,
          cluster: session.cluster,
          script: session.script,
          title: session.title,
        }}
        audioUrl={audioUrl}
        transcriptText={transcriptText}
        finalResult={finalResult}
        metrics={metrics}
        overallScore={overallScore}
        siblingDelta={delta}
        isFirstRun={isFirstRun}
        siblingAverage={siblingMean}
        siblingBest={siblingBest}
        siblingTimestamps={siblingTimestamps}
        tab={tab}
        fromLesson={fromLesson}
        returnTo={returnTo}
        curriculumClassId={curriculumClassId}
        curriculumLessonId={curriculumLessonId}
      />
      {fromLesson ? <ReturnToLesson className="w-fit" /> : null}
    </>
  );
}
