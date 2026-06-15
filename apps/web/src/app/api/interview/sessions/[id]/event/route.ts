import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { recordVoiceSessionCost } from "@thorneai/logger";

import { recordInterviewWebhookEvent } from "@/lib/interview";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const payloadSchema = z.object({
  type: z.string(),
  payload: z.unknown(),
});

const conversationEndPayloadSchema = z
  .object({
    source: z.string().optional(),
    endedAt: z.string().datetime().optional(),
  })
  .passthrough();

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

    await recordInterviewWebhookEvent({
      sessionId,
      payload: { type: parsed.data.type, payload: parsed.data.payload },
    });

    // Emit per-session ElevenLabs Agent voice cost on conversation_end.
    // Pricing is per-minute (Premium tier × buffer = $0.16/min worst case);
    // duration computed from session.startedAt → event endedAt (or now).
    // Idempotency: we ALSO set interview.endedAt only if it's null, so
    // double-fired events don't double-bill. The metric histogram will
    // dedupe via traces UI manually if a duplicate slips through, since
    // OTel histograms are append-only (acceptable for cost estimation).
    if (parsed.data.type === "conversation_end") {
      const endPayload = conversationEndPayloadSchema.safeParse(
        parsed.data.payload ?? {},
      );
      const endedAt = endPayload.success && endPayload.data.endedAt
        ? new Date(endPayload.data.endedAt)
        : new Date();
      const startedAt = interview.startedAt ?? interview.createdAt;
      const durationSeconds = Math.max(
        0,
        (endedAt.getTime() - startedAt.getTime()) / 1000,
      );

      // Cap absurd durations (clock skew, browser sleeping the tab, etc.)
      // at 2h to avoid emitting billion-dollar metrics on bad client data.
      const durationMinutes = Math.min(durationSeconds, 7200) / 60;

      if (durationMinutes > 0 && !interview.endedAt) {
        recordVoiceSessionCost({
          provider: "elevenlabs_agent",
          primaryUnits: durationMinutes,
          tenantId: interview.organizationId,
          userId: interview.userId,
          sourceModule: SOURCE_MODULES.INTERVIEW_VOICE_ELEVENLABS_AGENT,
          sourceType: "interview_session",
          sourceId: sessionId,
        });

        await prisma.interviewSession.update({
          where: { id: sessionId },
          data: { endedAt },
        });

        logger.info(
          {
            sessionId,
            userId: interview.userId,
            organizationId: interview.organizationId,
            durationMinutes,
            provider: "elevenlabs_agent",
          },
          "Recorded ElevenLabs Agent voice session cost",
        );
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to record event.",
      logTag: "[interview/sessions][event]",
    });
  }
}
