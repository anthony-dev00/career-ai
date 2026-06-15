import { NextResponse } from "next/server";
import { z } from "zod";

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
import { CREDIT_FEATURE_COST } from "@/lib/credits/plans";
import type { CreditFeature } from "@/lib/credits/types";
import { consumeCredits } from "@/lib/server/credits";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";
import { UserStatus } from "@thorneai/db";
import { apiErrorResponse } from "@/lib/server/api-errors";

const consumeSchema = z.object({
  feature: z.string(),
  description: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const payload = consumeSchema.safeParse(await request.json());
    if (!payload.success) {
      return NextResponse.json(
        { error: "Invalid payload", details: payload.error.flatten() },
        { status: 400 },
      );
    }

    const feature = payload.data.feature;
    if (!(feature in CREDIT_FEATURE_COST)) {
      return NextResponse.json({ error: "Unknown feature" }, { status: 400 });
    }

    try {
      const userRecord = await prisma.user.findUnique({
        where: { id: userId },
        select: { status: true, activeOrganizationId: true },
      });
      if (!userRecord?.activeOrganizationId) {
        return NextResponse.json(
          { error: "Organization not found" },
          { status: 404 },
        );
      }
      if (userRecord.status === UserStatus.DECOMMISSIONED) {
        return NextResponse.json({ error: "DECOMMISSIONED" }, { status: 403 });
      }

      const result = await consumeCredits({
        userId,
        organizationId: userRecord.activeOrganizationId,
        feature: feature as CreditFeature,
        description: payload.data.description,
      });

      return NextResponse.json({
        transactionId: result.transactionId,
        remaining: result.remaining,
      });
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
          { error: "INSUFFICIENT_CREDITS" },
          { status: 402 },
        );
      }
      return apiErrorResponse(error, {
        fallbackMessage: "Unable to consume credits.",
        logTag: "[credits/consume]",
      });
    }
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to consume credits.",
      logTag: "[credits/consume]",
    });
  }
}
