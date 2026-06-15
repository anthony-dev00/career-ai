import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { emitAuditEvent } from "@/lib/audit/log";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { calculatePoolRemaining } from "@/lib/server/pool-credits";
import { CreditTransactionType } from "@thorneai/db";

const patchSchema = z.object({
  poolCreditsTotal: z.number().int().nonnegative().optional(),
  overdraftPolicy: z.enum(["SOFT", "HARD"]).optional(),
  tokenEndDate: z.string().datetime().nullable().optional(),
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    await requireAdminPermission(PERMISSIONS.POOL_VIEW, id);

    const organization = await prisma.organization.findUnique({
      where: { id },
      select: {
        billingModel: true,
        tokenStartDate: true,
        tokenEndDate: true,
        creditPool: {
          select: {
            id: true,
            creditsTotal: true,
            creditsUsed: true,
            bonusCredits: true,
            overdraftPolicy: true,
          },
        },
      },
    });

    if (!organization) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (!organization.creditPool) {
      return NextResponse.json({
        billingModel: organization.billingModel,
        tokenEndDate: organization.tokenEndDate?.toISOString() ?? null,
        pool: null,
      });
    }

    const pool = organization.creditPool;
    const remaining = calculatePoolRemaining(pool);

    // Separate actual member consumption from admin adjustments.
    // creditsUsed = member_consumption - net_adjustments
    // So: member_consumption = creditsUsed + net_adjustments
    const adjustAgg = await prisma.creditTransaction.aggregate({
      where: {
        organizationId: id,
        type: CreditTransactionType.ADJUST,
      },
      _sum: { amount: true },
    });

    const netAdjustments = adjustAgg._sum.amount ?? 0;
    const consumed = Math.max(0, pool.creditsUsed + netAdjustments);
    // Effective budget = base budget + adjustments
    const effectiveBudget = pool.creditsTotal + pool.bonusCredits + Math.max(0, netAdjustments);
    const remainingPercent =
      effectiveBudget > 0
        ? Math.round((remaining / effectiveBudget) * 1000) / 10
        : 0;

    const daysSinceStart = Math.max(1, Math.ceil((Date.now() - organization.tokenStartDate.getTime()) / 86_400_000));
    const avgDailyConsumption = consumed / daysSinceStart;
    const daysUntilExhaustion = avgDailyConsumption > 0 ? Math.ceil(remaining / avgDailyConsumption) : null;
    const projectedExhaustionDate = daysUntilExhaustion
      ? new Date(Date.now() + daysUntilExhaustion * 86_400_000).toISOString().slice(0, 10)
      : null;

    const daysRemaining = organization.tokenEndDate
      ? Math.max(0, Math.ceil((organization.tokenEndDate.getTime() - Date.now()) / 86_400_000))
      : null;

    return NextResponse.json({
      billingModel: organization.billingModel,
      pool: {
        id: pool.id,
        creditsTotal: pool.creditsTotal,
        bonusCredits: pool.bonusCredits,
        remaining,
        remainingPercent,
        consumed,
        netAdjustments,
        effectiveBudget,
        overdraftPolicy: pool.overdraftPolicy,
        contractStart: organization.tokenStartDate?.toISOString() ?? null,
        contractEnd: organization.tokenEndDate?.toISOString() ?? null,
        daysRemaining,
        burnRate: {
          avgDailyConsumption: Math.round(avgDailyConsumption * 10) / 10,
          daysUntilExhaustion,
          projectedExhaustionDate,
        },
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load pool status.",
      logTag: "[admin/organizations][id]/pool[GET]",
    });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const context = await requireAdminPermission(PERMISSIONS.POOL_CREATE, id);

    const parsed = patchSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const pool = await prisma.creditPool.findUnique({
      where: { organizationId: id },
    });

    if (!pool) {
      return NextResponse.json({ error: "Pool not found for this organization" }, { status: 404 });
    }

    const poolData: Record<string, unknown> = {};
    if (parsed.data.poolCreditsTotal !== undefined) {
      poolData.creditsTotal = parsed.data.poolCreditsTotal;
    }
    if (parsed.data.overdraftPolicy !== undefined) {
      poolData.overdraftPolicy = parsed.data.overdraftPolicy;
    }

    if (Object.keys(poolData).length === 0 && parsed.data.tokenEndDate === undefined) {
      return NextResponse.json({ error: "No fields to update" }, { status: 400 });
    }

    // Update tokenEndDate on the Organization if provided (null clears it).
    if (parsed.data.tokenEndDate !== undefined) {
      await prisma.organization.update({
        where: { id },
        data: { tokenEndDate: parsed.data.tokenEndDate ? new Date(parsed.data.tokenEndDate) : null },
      });
    }

    let updatedPool = pool;
    if (Object.keys(poolData).length > 0) {
      updatedPool = await prisma.creditPool.update({
        where: { id: pool.id },
        data: poolData,
      });
    }

    // Audit trail — financial config mutations must be recorded.
    void emitAuditEvent({
      event: "POOL_CONFIG_UPDATED",
      organizationId: id,
      actorId: context.adminId,
      ipAddress: request.headers.get("x-forwarded-for") ?? null,
      userAgent: request.headers.get("user-agent") ?? null,
      metadata: parsed.data,
      crossPostToAdmin: true,
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] POOL_CONFIG_UPDATED emit failed",
      ),
    );

    return NextResponse.json({ pool: updatedPool });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update pool config.",
      logTag: "[admin/organizations][id]/pool[PATCH]",
    });
  }
}
