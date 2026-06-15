import { NextResponse } from "next/server";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { CV_WORKFLOW_ID } from "@/lib/cv/constants";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StartAnalysisPayload = {
  target_role?: string;
  target_focus?: string;
  ats_optimization?: boolean;
  simple_reading_mode?: boolean;
};

function resolveMastraBaseUrl() {
  const url =
    process.env.AI_SERVICE_URL ||
    process.env.AI_SERVER_URL ||
    process.env.MASTRA_BASE_URL ||
    "";
  return url || "http://localhost:4111";
}

export async function POST(
  request: Request,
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

    const cvSession = await prisma.cVAnalysisSession.findFirst({
      where: { id: sessionId, userId },
      select: {
        id: true,
        status: true,
        fileUrl: true,
        organizationId: true,
        targetRole: true,
        targetFocus: true,
      },
    });

    if (!cvSession) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Already done — return early
    if (cvSession.status === "completed") {
      return NextResponse.json({ success: true, session_id: sessionId });
    }

    // Parse optional body for analysis options
    let payload: StartAnalysisPayload = {};
    try {
      const contentType = request.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        payload = (await request.json()) as StartAnalysisPayload;
      }
    } catch {
      // no body is fine
    }

    const targetRole = payload.target_role ?? cvSession.targetRole ?? undefined;
    const targetFocus =
      payload.target_focus ?? cvSession.targetFocus ?? undefined;
    const atsOptimization = payload.ats_optimization ?? true;
    const simpleReadingMode = payload.simple_reading_mode ?? true;

    // Idempotent: skip DB update if already processing
    if (cvSession.status !== "processing") {
      await prisma.cVAnalysisSession.update({
        where: { id: sessionId },
        data: { status: "processing" },
      });
    }

    const baseUrl = resolveMastraBaseUrl().replace(/\/+$/, "");
    const endpoint = `${baseUrl}/api/workflows/${encodeURIComponent(CV_WORKFLOW_ID)}/start-async`;

    const mastraRes = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        // Shared secret with apps/ai — internal calls must carry it.
        "x-internal-secret": process.env.INTERNAL_SECRET ?? "",
      },
      body: JSON.stringify({
        runId: sessionId,
        inputData: {
          sessionId,
          fileKey: cvSession.fileUrl,
          userId,
          organizationId: organizationId ?? cvSession.organizationId,
          targetRole: targetRole ?? null,
          targetFocus: targetFocus ?? null,
          atsOptimization,
          simpleReadingMode,
        },
      }),
    });

    if (!mastraRes.ok) {
      const text = await mastraRes.text().catch(() => "");
      logger.error(
        { sessionId, status: mastraRes.status, body: text },
        "[api/cv/sessions/:sessionId/start] Mastra start failed",
      );
      await prisma.cVAnalysisSession.update({
        where: { id: sessionId },
        data: { status: "error" },
      });
      return NextResponse.json(
        { error: "Failed to start CV analysis workflow" },
        { status: 502 },
      );
    }

    return NextResponse.json({ success: true, session_id: sessionId });
  } catch (error) {
    await prisma.cVAnalysisSession.update({
      where: { id: (await context.params).sessionId },
      data: { status: "error" },
    }).catch(() => undefined);
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to start CV analysis.",
      logTag: "[api/cv/sessions/:sessionId/start][POST]",
    });
  }
}
