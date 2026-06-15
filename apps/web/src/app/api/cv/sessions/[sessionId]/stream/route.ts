import { NextResponse } from "next/server";
import { getSubscriptionToken } from "@inngest/realtime";

import { getServerSession } from "@/lib/auth/server";
import { inngestClient } from "@/lib/inngest/client";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { CV_WORKFLOW_ID } from "@/lib/cv/constants";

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

    const cvSession = await prisma.cVAnalysisSession.findFirst({
      where: { id: sessionId, userId: session.user.id },
      select: { id: true },
    });
    if (!cvSession) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // getSubscriptionToken returns { channel, topics, key } — pass it directly to subscribe() client-side
    const token = await getSubscriptionToken(inngestClient, {
      channel: `workflow:${CV_WORKFLOW_ID}:${sessionId}`,
      topics: ["watch"],
    });

    return NextResponse.json({ token });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to get CV stream token.",
      logTag: "[api/cv/sessions/:sessionId/stream][GET]",
    });
  }
}
