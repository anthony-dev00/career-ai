import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { CreditTransactionType } from "@thorneai/db";

const topUpSchema = z.object({
  amount: z.number().int().positive(),
  description: z.string().optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const context = await requireAdminPermission(PERMISSIONS.POOL_TOPUP, id);

    const parsed = topUpSchema.safeParse(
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

    const { amount, description } = parsed.data;

    const [updatedPool, transaction] = await prisma.$transaction([
      prisma.creditPool.update({
        where: { id: pool.id },
        data: { bonusCredits: { increment: amount } },
      }),
      prisma.creditTransaction.create({
        data: {
          type: CreditTransactionType.TOP_UP,
          feature: "admin_top_up",
          amount,
          description: description ?? `Admin top-up: +${amount} bonus credits`,
          organizationId: id,
          metadata: { adminId: context.adminId },
        },
        select: { id: true },
      }),
    ]);

    return NextResponse.json({ pool: updatedPool, transactionId: transaction.id });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to apply top-up.",
      logTag: "[admin/organizations][id]/pool/top-up[POST]",
    });
  }
}
