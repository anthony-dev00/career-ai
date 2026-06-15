import { NextRequest, NextResponse } from "next/server";
import { InterviewStatus, Prisma } from "@thorneai/db";
import { z } from "zod";

import { logger } from "@/lib/logger";
import { markInterviewSessionStatus, updateInterviewSessionIdentifiers } from "@/lib/interview";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { consumeCredits } from "@/lib/server/credits";
import { resolveBillingScopeForUser } from "@/lib/server/organizations";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const payloadSchema = z.object({
  status: z.nativeEnum(InterviewStatus).optional(),
  conversationId: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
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

    if (parsed.data.conversationId || parsed.data.metadata) {
      const metadata = parsed.data.metadata as Prisma.JsonValue | undefined;
      await updateInterviewSessionIdentifiers(sessionId, {
        conversationId: parsed.data.conversationId,
        metadata,
      });
    }

    if (parsed.data.status) {
      await markInterviewSessionStatus(sessionId, parsed.data.status, {
        endedAt:
          parsed.data.status === InterviewStatus.completed
            ? new Date()
            : undefined,
      });
      if (parsed.data.status === InterviewStatus.active) {
        await prisma.interviewSession.update({
          where: { id: sessionId },
          data: { startedAt: new Date() },
        });
      }
    }

    const latest = await prisma.interviewSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        userId: true,
        organizationId: true,
        startedAt: true,
        endedAt: true,
        createdAt: true,
        metadata: true,
      },
    });

    if (!latest) {
      return NextResponse.json({ ok: true });
    }

    const billingMeta =
      (latest.metadata as Record<string, unknown> | null)?.billing as
        | Record<string, unknown>
        | null;
    const aiBilling = billingMeta?.aiInterview as Record<string, unknown> | null;

    let billed: {
      tokens?: number;
      durationMs?: number;
      transactionId?: string | null;
      error?: string | null;
    } | null = aiBilling
      ? {
          tokens:
            typeof aiBilling.tokens === "number" ? aiBilling.tokens : undefined,
          durationMs:
            typeof aiBilling.durationMs === "number"
              ? aiBilling.durationMs
              : undefined,
          transactionId:
            typeof aiBilling.transactionId === "string"
              ? aiBilling.transactionId
              : undefined,
          error: typeof aiBilling.error === "string" ? aiBilling.error : null,
        }
      : null;

    const shouldBill =
      parsed.data.status === InterviewStatus.completed &&
      (!billed || !billed.transactionId);

    if (shouldBill) {
      const start = latest.startedAt ?? latest.createdAt ?? new Date();
      const end = latest.endedAt ?? new Date();
      const durationMs = Math.max(0, end.getTime() - start.getTime());
      const tokens = Math.floor(durationMs / 30000); // 1 TT per 30 seconds (2 TT per minute), rounded down

      try {
        if (tokens > 0) {
          const billingScope = await resolveBillingScopeForUser(
            latest.userId,
            latest.organizationId ?? undefined,
          );
          const debit = await consumeCredits({
            userId: latest.userId,
            organizationId: billingScope.organization.id,
            feature: "ai_interview",
            description: `AI interview ${sessionId} · ${formatDurationLabel(durationMs)}`,
            amountOverride: tokens,
            metadata: { sessionId, durationMs },
            allowWhenOverdrawn: true,
          });
          billed = {
            tokens,
            durationMs,
            transactionId: debit.transactionId,
            error: null,
          };
        } else {
          billed = { tokens: 0, durationMs, transactionId: null, error: null };
        }
      } catch (error) {
        logger.error({ error: String(error) }, "[Interview][billing]");
        billed = {
          tokens,
          durationMs,
          transactionId: null,
          error: error instanceof Error ? error.message : "Unknown billing error",
        };
      }

      const baseMetadata =
        (latest.metadata as Record<string, unknown> | null) ?? {};
      const nextMetadata = {
        ...baseMetadata,
        billing: {
          ...(billingMeta ?? {}),
          aiInterview: {
            rateTokensPerMinute: 2,
            rounding: "floor_30s",
            tokens: billed?.tokens ?? tokens,
            durationMs: billed?.durationMs ?? durationMs,
            transactionId:
              billed?.transactionId ?? (tokens === 0 ? "no-charge" : null),
            billedAt: new Date().toISOString(),
            error: billed?.error ?? null,
          },
        },
      };

      await prisma.interviewSession.update({
        where: { id: sessionId },
        data: { metadata: nextMetadata },
      });
    }

    return NextResponse.json({
      ok: true,
      billing: billed,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update interview status.",
      logTag: "[interview/sessions][status]",
    });
  }
}

function formatDurationLabel(ms: number) {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  if (minutes === 0) return `${seconds}s`;
  return `${minutes}m ${seconds.toString().padStart(2, "0")}s`;
}
