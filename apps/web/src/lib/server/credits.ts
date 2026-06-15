import { CreditTransactionType, Prisma, type CreditWallet } from "@thorneai/db";

import { CREDIT_FEATURE_COST } from "@/lib/credits/plans";
import { isRateLimitedFeature } from "@/lib/credits/constants";
import type { CreditFeature } from "@/lib/credits/types";
import { prisma } from "@/lib/prisma";

type PrismaOrTx = typeof prisma | Prisma.TransactionClient;

function clampDay(year: number, month: number, day: number) {
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Math.min(day, daysInMonth);
}

export function nextResetFromAnchor(anchor: Date, from: Date = new Date()): Date {
  const anchorDay = anchor.getUTCDate();
  const currentMonthReset = new Date(
    Date.UTC(
      from.getUTCFullYear(),
      from.getUTCMonth(),
      clampDay(from.getUTCFullYear(), from.getUTCMonth(), anchorDay),
    ),
  );
  if (from < currentMonthReset) {
    return currentMonthReset;
  }
  const nextMonth = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
  const nextResetDay = clampDay(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth(), anchorDay);
  return new Date(Date.UTC(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth(), nextResetDay));
}

async function getOrganizationConfig(organizationId: string) {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true,
      tokensMonthly: true,
      tokenStartDate: true,
      tokenEndDate: true,
    },
  });
  if (!organization) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }
  return organization;
}

export async function ensureCreditWallet(options: {
  userId: string;
  organizationId: string;
}): Promise<CreditWallet> {
  const { userId, organizationId } = options;

  const org = await getOrganizationConfig(organizationId);
  const monthly = org.tokensMonthly ?? 0;
  const anchor = org.tokenStartDate;
  const now = new Date();
  const nextReset = nextResetFromAnchor(anchor, now);

  return prisma.creditWallet.upsert({
    where: { userId },
    create: {
      userId,
      creditsMonthly: monthly,
      creditsUsed: 0,
      bonusCredits: 0,
      topUpBalanceCents: 0,
      lastResetAt: anchor,
      nextResetAt: nextReset,
    },
    update: {
      creditsMonthly: monthly,
      nextResetAt: nextReset,
    },
  });
}

export async function refreshWalletIfNeeded(
  wallet: CreditWallet,
  organizationId: string,
  client: PrismaOrTx = prisma,
): Promise<CreditWallet> {
  const org = await getOrganizationConfig(organizationId);
  const now = new Date();

  if (org.tokenEndDate && now > org.tokenEndDate) {
    return client.creditWallet.update({
      where: { id: wallet.id },
      data: {
        creditsMonthly: 0,
        creditsUsed: 0,
        lastResetAt: org.tokenEndDate,
        nextResetAt: org.tokenEndDate,
      },
    });
  }

  if (wallet.nextResetAt > now) {
    return wallet;
  }

  const nextReset = nextResetFromAnchor(org.tokenStartDate, now);
  return client.creditWallet.update({
    where: { id: wallet.id },
    data: {
      creditsUsed: 0,
      creditsMonthly: org.tokensMonthly ?? 0,
      lastResetAt: now,
      nextResetAt: nextReset,
    },
  });
}

export function calculateRemainingCredits(wallet: CreditWallet): number {
  return wallet.creditsMonthly + wallet.bonusCredits - wallet.creditsUsed;
}

function assertWalletCanConsume(
  wallet: CreditWallet,
  options?: { allowWhenOverdrawn?: boolean },
): number {
  const remaining = calculateRemainingCredits(wallet);
  if (!options?.allowWhenOverdrawn && remaining < 0) {
    throw new Error("INSUFFICIENT_CREDITS");
  }
  return remaining;
}

export async function consumeCredits(options: {
  userId: string;
  organizationId: string;
  feature: CreditFeature;
  description?: string;
  metadata?: Prisma.InputJsonValue;
  amountOverride?: number;
  allowWhenOverdrawn?: boolean;
}): Promise<{ transactionId: string | null; remaining: number }> {
  const {
    userId,
    organizationId,
    feature,
    description,
    metadata,
    amountOverride,
    allowWhenOverdrawn = false,
  } = options;
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { billingModel: true },
  });
  const gateCheck = !allowWhenOverdrawn;
  if (gateCheck && isRateLimitedFeature(feature)) {
    const { runSessionGates } = await import("@/lib/credits/rate-limits");
    await runSessionGates({ userId, organizationId, featureKey: feature });
  }

  if (org?.billingModel === "POOLED") {
    const { consumePooledCredits } = await import("@/lib/server/pool-credits");
    return consumePooledCredits(userId, organizationId, feature, {
      amount: amountOverride,
      description,
      metadata,
      gateCheck,
    });
  }

  const normalizedOverride =
    typeof amountOverride === "number" && Number.isFinite(amountOverride) && amountOverride >= 0
      ? Math.floor(amountOverride)
      : null;
  const cost = normalizedOverride ?? CREDIT_FEATURE_COST[feature] ?? 0;
  const baseWallet = await ensureCreditWallet({
    userId,
    organizationId,
  });

  if (cost === 0) {
    const refreshed = await refreshWalletIfNeeded(baseWallet, organizationId);
    assertWalletCanConsume(refreshed, { allowWhenOverdrawn });
    return { transactionId: null, remaining: calculateRemainingCredits(refreshed) };
  }

  return prisma.$transaction(async (tx) => {
    const walletRecord = await tx.creditWallet.findUnique({
      where: { id: baseWallet.id },
    });

    if (!walletRecord) {
      throw new Error("WALLET_NOT_INITIALISED");
    }

    const normalized = await refreshWalletIfNeeded(walletRecord, organizationId, tx);
    assertWalletCanConsume(normalized, { allowWhenOverdrawn });

    // Core billing rule: debits may push a wallet negative; we settle the deficit
    // against the user's current balance instead of rejecting the run.
    const updated = await tx.creditWallet.update({
      where: { id: normalized.id },
      data: { creditsUsed: { increment: cost } },
    });

    const transaction = await tx.creditTransaction.create({
      data: {
        walletId: updated.id,
        type: CreditTransactionType.DEBIT,
        feature,
        amount: cost,
        description,
        metadata,
      },
    });

    return { transactionId: transaction.id, remaining: calculateRemainingCredits(updated) };
  });
}

export async function consumeFractionalCredits(options: {
  userId: string;
  organizationId: string;
  feature: CreditFeature;
  /**
   * 1 = 0.1 TT, 10 = 1.0 TT
   */
  unitsTenths?: number;
  description?: string;
  metadata?: Prisma.InputJsonValue;
  allowWhenOverdrawn?: boolean;
}): Promise<{ transactionId: string; remaining: number; debited: number }> {
  const {
    userId,
    organizationId,
    feature,
    unitsTenths = 1,
    description,
    metadata,
    allowWhenOverdrawn = false,
  } = options;

  const orgForFractional = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { billingModel: true },
  });
  const gateCheck = !allowWhenOverdrawn;
  if (gateCheck && isRateLimitedFeature(feature)) {
    const { runSessionGates } = await import("@/lib/credits/rate-limits");
    await runSessionGates({ userId, organizationId, featureKey: feature });
  }

  if (orgForFractional?.billingModel === "POOLED") {
    const { consumeFractionalPooledCredits } = await import("@/lib/server/pool-credits");
    const result = await consumeFractionalPooledCredits(userId, organizationId, feature, {
      unitsTenths: unitsTenths ?? 1,
      description,
      metadata: metadata as Prisma.InputJsonValue | undefined,
    });
    return {
      transactionId: result.transactionId ?? "",
      remaining: result.remaining,
      debited: result.tokensToDebit,
    };
  }

  const normalizedUnits = Math.max(1, Math.floor(unitsTenths));
  const baseWallet = await ensureCreditWallet({
    userId,
    organizationId,
  });

  return prisma.$transaction(async (tx) => {
    const walletRecord = await tx.creditWallet.findUnique({
      where: { id: baseWallet.id },
    });

    if (!walletRecord) {
      throw new Error("WALLET_NOT_INITIALISED");
    }

    const normalizedWallet = await refreshWalletIfNeeded(
      walletRecord,
      organizationId,
      tx,
    );
    assertWalletCanConsume(normalizedWallet, { allowWhenOverdrawn });

    const priorEvents = await tx.creditTransaction.count({
      where: {
        walletId: normalizedWallet.id,
        type: CreditTransactionType.DEBIT,
        feature,
      },
    });

    const chargeBefore = Math.floor(priorEvents / 10);
    const chargeAfter = Math.floor((priorEvents + normalizedUnits) / 10);
    const debitAmount = Math.max(0, chargeAfter - chargeBefore);

    let nextWallet = normalizedWallet;
    if (debitAmount > 0) {
      // Fractional billing follows the same negative-balance rule as fixed-cost debits.
      nextWallet = await tx.creditWallet.update({
        where: { id: normalizedWallet.id },
        data: { creditsUsed: { increment: debitAmount } },
      });
    }

    const transaction = await tx.creditTransaction.create({
      data: {
        walletId: nextWallet.id,
        type: CreditTransactionType.DEBIT,
        feature,
        amount: debitAmount,
        description,
        metadata:
          (metadata as Prisma.InputJsonValue | undefined) ?? ({
            fractionalBilling: {
              unitsTenths: normalizedUnits,
              displayCost: `${(normalizedUnits / 10).toFixed(1)} TT`,
              debitedTokens: debitAmount,
            },
          } as Prisma.InputJsonValue),
      },
    });

    return {
      transactionId: transaction.id,
      remaining: calculateRemainingCredits(nextWallet),
      debited: debitAmount,
    };
  });
}

export async function refundCredits(transactionId: string): Promise<void> {
  const transaction = await prisma.creditTransaction.findUnique({
    where: { id: transactionId },
  });

  if (!transaction) {
    return;
  }

  if (!transaction.walletId) {
    // Pooled transaction — route to pool-credits refund handler
    const { refundPooledCredits } = await import("@/lib/server/pool-credits");
    return refundPooledCredits(transactionId);
  }

  // Idempotency + refund wrapped in one interactive transaction so
  // concurrent calls cannot both pass the check and double-refund.
  await prisma.$transaction(async (tx) => {
    const existingRefund = await tx.creditTransaction.findFirst({
      where: {
        type: CreditTransactionType.REFUND,
        metadata: { path: ["refundFor"], equals: transactionId },
      },
      select: { id: true },
    });
    if (existingRefund) {
      return;
    }

    await tx.creditWallet.update({
      where: { id: transaction.walletId! },
      data: { creditsUsed: { decrement: transaction.amount } },
    });
    await tx.creditTransaction.create({
      data: {
        walletId: transaction.walletId!,
        type: CreditTransactionType.REFUND,
        feature: transaction.feature as CreditFeature,
        amount: transaction.amount,
        description: "Refunded automatically",
        metadata: { refundFor: transactionId },
      },
    });
  });
}
