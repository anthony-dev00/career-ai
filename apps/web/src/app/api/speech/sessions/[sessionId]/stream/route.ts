import { NextResponse } from "next/server";
import { getSubscriptionToken } from "@inngest/realtime";

import { getServerSession } from "@/lib/auth/server";
import { inngestClient } from "@/lib/inngest/client";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { SPEECH_WORKFLOW_ID } from "@/lib/speech/constants";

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
      select: { id: true },
    });
    if (!speechSession) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const token = await getSubscriptionToken(inngestClient, {
      channel: `workflow:${SPEECH_WORKFLOW_ID}:${sessionId}`,
      topics: ["watch"],
    });

    return NextResponse.json({ token });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to get speech stream token.",
      logTag: "[api/speech/sessions/:sessionId/stream][GET]",
    });
  }
}
