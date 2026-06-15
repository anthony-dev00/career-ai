import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@deepgram/sdk";

import { logger } from "@/lib/logger";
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
import { prisma } from "@/lib/prisma";
import { consumeCredits } from "@/lib/server/credits";
import { getMembershipForUser } from "@/lib/server/organizations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSpeechSessionSchema = z.object({
  cluster: z.string().trim().min(1).optional().nullable(),
  job_role: z.string().trim().min(1).optional().nullable(),
  script: z.string().trim().min(1).optional().nullable(),
  presentation_mode: z.boolean().optional().default(false),
});

async function issueDeepgramToken(): Promise<{ token: string; expires_at: string }> {
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) throw new Error("DEEPGRAM_API_KEY is not set");

  const deepgram = createClient(apiKey);
  const TOKEN_TTL_SECONDS = 3600;
  const response = await deepgram.auth.grantToken({ ttl_seconds: TOKEN_TTL_SECONDS });

  if (response.error) throw new Error(`Deepgram token error: ${response.error.message}`);
  const token = response.result?.access_token;
  if (!token) throw new Error("Deepgram did not return a token");

  const expiresAt = new Date(Date.now() + TOKEN_TTL_SECONDS * 1000).toISOString();
  return { token, expires_at: expiresAt };
}

export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (!session?.user?.id || !session.jwt) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = createSpeechSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const membership = await getMembershipForUser(
      session.user.id,
      session.user.organizationId ?? undefined,
    );

    await consumeCredits({
      userId: session.user.id,
      organizationId: membership.organizationId,
      feature: "speech_session",
      description: "Speech session preflight (no charge)",
      amountOverride: 0,
    });

    const createdSession = await prisma.speechCoachSession.create({
      data: {
        userId: session.user.id,
        organizationId: membership.organizationId,
        cluster: parsed.data.cluster ?? null,
        jobRole: parsed.data.job_role ?? null,
        script: parsed.data.script ?? null,
        presentationMode: parsed.data.presentation_mode ?? false,
      },
      select: { id: true },
    });

    const { token, expires_at } = await issueDeepgramToken();

    return NextResponse.json(
      {
        session_id: createdSession.id,
        token,
        expires_at,
      },
      { status: 201 },
    );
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
            "Your Thorne Token balance is overdrawn. Top up before starting a new speech session.",
        },
        { status: 402 },
      );
    }
    logger.error({ error: String(error) }, "[api/speech/sessions][POST]");
    return NextResponse.json(
      { error: "Unable to create speech session" },
      { status: 500 },
    );
  }
}
