import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { CreditTransactionType } from "@thorneai/db";

const MAX_ADJUST = 1_000_000;

const adjustSchema = z.object({
  amount: z.number().int().min(-MAX_ADJUST).max(MAX_ADJUST),
  description: z.string().min(1),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const context = await requireAdminPermission(PERMISSIONS.POOL_CREATE, id);

    const parsed = adjustSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const pool = await prisma.creditPool.findUnique({
      where: { organizationId: id },
      select: { id: true, creditsUsed: true, creditsTotal: true, bonusCredits: true },
    });

    if (!pool) {
      return NextResponse.json({ error: "Pool not found for this organization" }, { status: 404 });
    }

    const { amount, description } = parsed.data;

    // Positive amount = add credits to pool (decrease creditsUsed → remaining goes UP)
    // Negative amount = remove credits from pool (increase creditsUsed → remaining goes DOWN)
    // The remaining-credits guard and the debit are inside a single interactive
    // transaction so concurrent adjustments cannot both pass the check (TOCTOU).
    const result = await prisma.$transaction(async (tx) => {
      // Re-read pool inside the transaction for a consistent snapshot.
      const freshPool = await tx.creditPool.findUnique({
        where: { id: pool.id },
        select: { id: true, creditsUsed: true, creditsTotal: true, bonusCredits: true },
      });
      if (!freshPool) {
        throw new Error("POOL_NOT_FOUND");
      }

      if (amount < 0) {
        const remaining =
          freshPool.creditsTotal + freshPool.bonusCredits - freshPool.creditsUsed;
        if (remaining + amount < 0) {
          return {
            kind: "insufficient" as const,
            remaining,
          };
        }
      }

      const updatedPool = await tx.creditPool.update({
        where: { id: freshPool.id },
        data: { creditsUsed: { decrement: amount } },
      });
      const transaction = await tx.creditTransaction.create({
        data: {
          type: CreditTransactionType.ADJUST,
          feature: "admin_adjust",
          amount, // positive = credits added, negative = credits removed
          description,
          organizationId: id,
          metadata: { adminId: context.adminId },
        },
        select: { id: true },
      });

      return { kind: "ok" as const, pool: updatedPool, transactionId: transaction.id };
    });

    if (result.kind === "insufficient") {
      return NextResponse.json(
        {
          error: `Cannot remove ${Math.abs(amount).toLocaleString()} credits — only ${result.remaining.toLocaleString()} remaining in the pool.`,
        },
        { status: 422 },
      );
    }

    return NextResponse.json({ pool: result.pool, transactionId: result.transactionId });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to apply adjustment.",
      logTag: "[admin/organizations][id]/pool/adjust[POST]",
    });
  }
}
