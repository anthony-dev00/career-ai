import { NextResponse } from "next/server";
import { CreditTransactionType } from "@thorneai/db";

import { prisma } from "@/lib/prisma";
import { ensureCreditWallet } from "@/lib/server/credits";
import { resolveBillingScopeForUser } from "@/lib/server/organizations";
import { getUser } from "@/utils/auth";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET() {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const context = await resolveBillingScopeForUser(userId);

    const wallet = await ensureCreditWallet({
      userId,
      organizationId: context.organization.id,
    });

    const transactions = await prisma.creditTransaction.findMany({
      where: {
        walletId: wallet.id,
        type: CreditTransactionType.DEBIT,
      },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        feature: true,
        amount: true,
        description: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      transactions: transactions.map((tx) => ({
        ...tx,
        createdAt: tx.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load credit activity.",
      logTag: "[credits/activity]",
    });
  }
}
