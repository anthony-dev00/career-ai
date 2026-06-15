import { NextRequest, NextResponse } from "next/server";
import { InterviewStatus } from "@thorneai/db";
import { z } from "zod";

import { logger } from "@/lib/logger";
import { createInterviewSessionForUser } from "@/lib/interview";
import { getServerSession } from "@/lib/auth/server";
import {
  buildConcurrencyLimitErrorPayload,
  buildRateLimitErrorPayload,
  ConcurrencyLimitError,
  ContractExpiredError,
  MemberSuspendedError,
  PoolExhaustedError,
  RateLimitError,
  UserCapReachedError,
} from "@/lib/credits/errors";
import { consumeCredits } from "@/lib/server/credits";
import { resolveBillingScopeForUser } from "@/lib/server/organizations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSessionSchema = z.object({
  agentId: z.string().optional(),
  conversationId: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
  cluster: z.string().optional(),
  job_role: z.string().optional(),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  industry: z.string().optional(),
  target_role: z.string().optional(),
  question_focus: z.string().optional(),
  from_lesson: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createSessionSchema.safeParse(body ?? {});

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const requestMetadata =
      parsed.data.metadata &&
      typeof parsed.data.metadata === "object" &&
      !Array.isArray(parsed.data.metadata)
        ? (parsed.data.metadata as Record<string, unknown>)
        : {};
    const requestDynamicVariables =
      requestMetadata.dynamicVariables &&
      typeof requestMetadata.dynamicVariables === "object" &&
      !Array.isArray(requestMetadata.dynamicVariables)
        ? (requestMetadata.dynamicVariables as Record<string, unknown>)
        : {};

    const billing = await resolveBillingScopeForUser(session.user.id);
    await consumeCredits({
      userId: session.user.id,
      organizationId: billing.organization.id,
      feature: "ai_interview",
      description: "AI interview session preflight (no charge)",
      amountOverride: 0,
    });

    const interviewSession = await createInterviewSessionForUser({
      userId: session.user.id,
      agentId: parsed.data.agentId,
      conversationId: parsed.data.conversationId,
      metadata: {
        ...requestMetadata,
        creditsFeature: "ai_interview",
        billing: {
          aiInterview: {
            rateTokensPerMinute: 2,
            rounding: "floor_30s",
          },
        },
        dynamicVariables: {
          ...requestDynamicVariables,
          ...(parsed.data.cluster !== undefined && { cluster: parsed.data.cluster }),
          ...(parsed.data.job_role !== undefined && { job_role: parsed.data.job_role }),
          ...(parsed.data.first_name !== undefined && { first_name: parsed.data.first_name }),
          ...(parsed.data.last_name !== undefined && { last_name: parsed.data.last_name }),
          ...(parsed.data.industry !== undefined && { industry: parsed.data.industry }),
          ...(parsed.data.target_role !== undefined && { target_role: parsed.data.target_role }),
          ...(parsed.data.question_focus !== undefined && { question_focus: parsed.data.question_focus }),
          ...(parsed.data.from_lesson !== undefined && { from_lesson: parsed.data.from_lesson }),
        },
      },
      status: InterviewStatus.created,
      startedAt: new Date(),
    });

    return NextResponse.json({ session: interviewSession });
  } catch (error) {
    if (error instanceof ContractExpiredError) {
      return NextResponse.json(
        { error: error.message, code: "CONTRACT_EXPIRED", expiredDate: error.expiredDate },
        { status: 403 },
      );
    }
    if (error instanceof MemberSuspendedError) {
      return NextResponse.json(
        { error: error.message, code: "MEMBER_SUSPENDED" },
        { status: 403 },
      );
    }
    if (error instanceof ConcurrencyLimitError) {
      return NextResponse.json(buildConcurrencyLimitErrorPayload(error), { status: 429 });
    }
    if (error instanceof RateLimitError) {
      return NextResponse.json(buildRateLimitErrorPayload(error), { status: 429 });
    }
    if (error instanceof PoolExhaustedError) {
      return NextResponse.json(
        { error: "POOL_EXHAUSTED", message: error.message },
        { status: 402 },
      );
    }

    if (error instanceof UserCapReachedError) {
      return NextResponse.json(
        {
          error: "USER_CAP_REACHED",
          message: error.message,
          resetsAt: error.resetsAt?.toISOString() ?? null,
        },
        { status: 429 },
      );
    }

    if (error instanceof Error && error.message === "INSUFFICIENT_CREDITS") {
      return NextResponse.json(
        {
          error:
            "Your Thorne Token balance is overdrawn. Top up before starting a new AI interview.",
        },
        { status: 402 },
      );
    }
    logger.error({ error: String(error) }, "[Interview][sessions][POST]");
    return NextResponse.json(
      { error: "Unable to create interview session" },
      { status: 500 },
    );
  }
}
