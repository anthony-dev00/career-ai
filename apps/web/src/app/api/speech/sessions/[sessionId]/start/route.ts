import { NextResponse } from "next/server";

import { getServerSession } from "@/lib/auth/server";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { SPEECH_WORKFLOW_ID } from "@/lib/speech/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveMastraBaseUrl() {
  const url =
    process.env.AI_SERVICE_URL ||
    process.env.AI_SERVER_URL ||
    process.env.MASTRA_BASE_URL ||
    "";
  return url || "http://localhost:4111";
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sessionId } = await context.params;
    const userId = session.user.id;
    const organizationId = session.user.organizationId;

    const speechSession = await prisma.speechCoachSession.findFirst({
      where: { id: sessionId, userId },
      select: {
        id: true,
        audioFileKey: true,
        transcriptFileKey: true,
        slideFileKey: true,
        slideTimestamps: true,
        organizationId: true,
        cluster: true,
        jobRole: true,
        script: true,
        started: true,
        endedAt: true,
      },
    });

    if (!speechSession) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!speechSession.audioFileKey) {
      return NextResponse.json(
        { error: "No audio file found for this session. Upload audio before starting analysis." },
        { status: 422 },
      );
    }

    // Already completed — return early
    if (speechSession.started && speechSession.endedAt) {
      const existing = await prisma.speechCoachAnalysisData.findFirst({
        where: { sessionId, progressStage: "completed" },
        select: { id: true },
      });
      if (existing) {
        return NextResponse.json({ success: true, session_id: sessionId });
      }
    }

    const baseUrl = resolveMastraBaseUrl().replace(/\/+$/, "");
    const endpoint = `${baseUrl}/api/workflows/${encodeURIComponent(SPEECH_WORKFLOW_ID)}/start-async`;

    let mastraRes: Response;
    try {
      mastraRes = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-secret": process.env.INTERNAL_SECRET ?? "",
        },
        body: JSON.stringify({
          runId: sessionId,
          inputData: {
            sessionId,
            audioFileKey: speechSession.audioFileKey,
            transcriptFileKey: speechSession.transcriptFileKey ?? null,
            slideFileKey: speechSession.slideFileKey ?? null,
            slideTimestamps: speechSession.slideTimestamps ?? null,
            userId,
            organizationId: organizationId ?? speechSession.organizationId,
            cluster: speechSession.cluster ?? null,
            jobRole: speechSession.jobRole ?? null,
            script: speechSession.script ?? null,
          },
        }),
      });
    } catch (fetchErr) {
      const message = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
      logger.error({ endpoint, message }, "[api/speech/sessions/start] Mastra unreachable");
      return NextResponse.json(
        { error: "Speech analysis service is unavailable. Please try again shortly." },
        { status: 503 },
      );
    }

    if (!mastraRes.ok) {
      const text = await mastraRes.text().catch(() => "");
      logger.error({ status: mastraRes.status, text }, "[api/speech/sessions/start] Mastra workflow start failed");
      return NextResponse.json(
        { error: "Failed to start speech analysis workflow" },
        { status: 502 },
      );
    }

    return NextResponse.json({ success: true, session_id: sessionId });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to start speech analysis.",
      logTag: "[api/speech/sessions/:sessionId/start][POST]",
    });
  }
}
