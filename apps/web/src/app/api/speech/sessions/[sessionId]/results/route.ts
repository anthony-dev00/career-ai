import { NextResponse } from "next/server";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sessionId } = await context.params;

    const speechSession = await prisma.speechCoachSession.findFirst({
      where: { id: sessionId, userId: session.user.id },
      select: {
        id: true,
        started: true,
        cluster: true,
        jobRole: true,
        script: true,
        transcript: true,
        speechCoachAnalysis: {
          select: {
            analysisData: true,
            progressStage: true,
            progressPercent: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        speechCoachTranscripts: {
          orderBy: { version: "asc" },
          select: {
            id: true,
            version: true,
            transcript: true,
            transcriptData: true,
            isFinal: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!speechSession) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!speechSession.speechCoachAnalysis) {
      return NextResponse.json(
        { error: "Analysis results not found for this session" },
        { status: 404 },
      );
    }

    const activeTranscript =
      speechSession.speechCoachTranscripts[speechSession.speechCoachTranscripts.length - 1] ?? null;

    return NextResponse.json({
      success: true,
      message: "Analysis results retrieved successfully",
      session_id: sessionId,
      started: speechSession.started,
      cluster: speechSession.cluster,
      job_role: speechSession.jobRole,
      script: speechSession.script,
      transcript: speechSession.transcript,
      active_transcript_version_id: activeTranscript?.id ?? null,
      transcript_versions: speechSession.speechCoachTranscripts.map((t) => ({
        id: t.id,
        version: t.version,
        transcript: t.transcript,
        transcript_json: t.transcriptData,
        is_final: t.isFinal,
        created_at: t.createdAt,
        updated_at: t.updatedAt,
      })),
      analysis_data: speechSession.speechCoachAnalysis.analysisData,
      progress_stage: speechSession.speechCoachAnalysis.progressStage,
      progress_percent: speechSession.speechCoachAnalysis.progressPercent,
      created_at: speechSession.speechCoachAnalysis.createdAt,
      updated_at: speechSession.speechCoachAnalysis.updatedAt,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to retrieve analysis results.",
      logTag: "[api/speech/sessions/:sessionId/results][GET]",
    });
  }
}
