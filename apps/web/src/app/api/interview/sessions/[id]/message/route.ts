import { NextRequest, NextResponse } from "next/server";
import { InterviewRole } from "@thorneai/db";
import { z } from "zod";

import { appendInterviewTranscript } from "@/lib/interview";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const payloadSchema = z.object({
  role: z.enum(["user", "ai", "system"]).default("ai"),
  content: z.string().min(1),
  messageId: z.string().optional(),
  offsetMs: z.number().optional(),
  turn: z.number().optional(),
  conversationId: z.string().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const params = await context.params;
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sessionId = Array.isArray(params.id) ? params.id[0] : params.id;

    const interview = await prisma.interviewSession.findFirst({
      where: { id: sessionId, userId: session.user.id },
    });

    if (!interview) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const parsed = payloadSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const created = await appendInterviewTranscript({
      sessionId,
      role: parsed.data.role as InterviewRole,
      text: parsed.data.content,
      offsetMs: parsed.data.offsetMs,
      turn: parsed.data.turn,
    });

    if (parsed.data.conversationId && !interview.conversationId) {
      await prisma.interviewSession.update({
        where: { id: sessionId },
        data: { conversationId: parsed.data.conversationId },
      });
    }

    return NextResponse.json({ transcript: created });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to save message.",
      logTag: "[interview/sessions][message]",
    });
  }
}
