import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.object({
  script: z.string().trim().min(1).optional().nullable(),
  cluster: z.string().trim().min(1).optional().nullable(),
  job_role: z.string().trim().min(1).optional().nullable(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sessionId } = await context.params;
    const userId = session.user.id;

    const speechSession = await prisma.speechCoachSession.findFirst({
      where: { id: sessionId, userId },
      select: { id: true, started: true },
    });
    if (!speechSession) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (speechSession.started) {
      return NextResponse.json({ error: "Session already started" }, { status: 409 });
    }

    const body = await request.json().catch(() => ({}));
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    await prisma.speechCoachSession.update({
      where: { id: sessionId },
      data: {
        script: parsed.data.script ?? undefined,
        cluster: parsed.data.cluster ?? undefined,
        jobRole: parsed.data.job_role ?? undefined,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update session.",
      logTag: "[api/speech/sessions/:sessionId/patch][PATCH]",
    });
  }
}
