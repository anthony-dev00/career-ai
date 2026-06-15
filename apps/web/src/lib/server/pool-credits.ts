import { CreditTransactionType, OverdraftPolicy, Prisma } from "@thorneai/db";

import { ContractExpiredError, PoolExhaustedError } from "@/lib/credits/errors";
import { CREDIT_FEATURE_COST } from "@/lib/credits/plans";
import { endOfDayInTimezone } from "@/lib/credits/rate-limits";
import type { CreditFeature, FractionalUnitsMap } from "@/lib/credits/types";
import { prisma } from "@/lib/prisma";

// ---------------------------------------------------------------------------
// Pure helpers — no side effects, exported for testing
// ---------------------------------------------------------------------------

export function calculatePoolRemaining(pool: {
  creditsTotal: number;
  bonusCredits: number;
  creditsUsed: number;
}): number {
  return pool.creditsTotal + pool.bonusCredits - pool.creditsUsed;
}

/**
 * Given prior accumulated tenth-units and newly added units, returns how many
 * whole credits should be debited now (each 10 tenth-units = 1 credit).
 */
export function computeFractionalDebit(
  priorUnits: number,
  newUnits: number,
): number {
  const newTotal = priorUnits + newUnits;
  return Math.floor(newTotal / 10) - Math.floor(priorUnits / 10);
}

// ---------------------------------------------------------------------------
// Main consumption function
// ---------------------------------------------------------------------------

export async function consumePooledCredits(
  userId: string,
  organizationId: string,
  feature: CreditFeature,
  opts: {
    gateCheck?: boolean;
    amount?: number;
    description?: string;
    metadata?: Prisma.InputJsonValue;
  } = {},
): Promise<{ transactionId: string | null; remaining: number }> {
  const { gateCheck = true, description, metadata } = opts;

  const normalizedAmount =
    typeof opts.amount === "number" &&
    Number.isFinite(opts.amount) &&
    opts.amount >= 0
      ? Math.floor(opts.amount)
      : null;
  const cost = normalizedAmount ?? CREDIT_FEATURE_COST[feature] ?? 0;

  // 1. Load CreditPool + OrganizationMember + Organization.tokenEndDate in parallel
  const [pool, member, org] = await Promise.all([
    prisma.creditPool.findUnique({
      where: { organizationId },
      select: {
        id: true,
        creditsTotal: true,
        creditsUsed: true,
        bonusCredits: true,
        overdraftPolicy: true,
      },
    }),
    prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      select: { id: true },
    }),
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { tokenEndDate: true, timezone: true },
    }),
  ]);

  if (!pool) {
    throw new Error("CREDIT_POOL_NOT_FOUND");
  }
  if (!member) {
    throw new Error("ORGANIZATION_MEMBER_NOT_FOUND");
  }
  if (!org) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }

  // 2. Gate check — expiry and overdraft checks only apply at session creation
  if (gateCheck) {
    if (org.tokenEndDate) {
      const expiry = endOfDayInTimezone(
        org.tokenEndDate,
        org.timezone ?? "UTC",
      );
      if (new Date() > expiry) {
        throw new ContractExpiredError(
          org.tokenEndDate.toISOString().slice(0, 10),
        );
      }
    }
    if (pool.overdraftPolicy === OverdraftPolicy.HARD) {
      const remaining = calculatePoolRemaining(pool);
      if (remaining < cost) {
        throw new PoolExhaustedError();
      }
    }
  }

  if (cost === 0) {
    return { transactionId: null, remaining: calculatePoolRemaining(pool) };
  }

  // 3. Debit
  // Use conditional SQL only for HARD policy when gate-checking (session creation).
  // When gateCheck is false (session completion, fractional billing), ALWAYS use
  // atomic increment — completed sessions must record their consumption even if
  // the pool has been exhausted since the session started.
  if (pool.overdraftPolicy === OverdraftPolicy.SOFT || !gateCheck) {
    // Atomic increments — no conditional guard needed for SOFT policy
    const [updatedPool, transaction] = await prisma.$transaction([
      prisma.creditPool.update({
        where: { id: pool.id },
        data: { creditsUsed: { increment: cost } },
        select: { creditsTotal: true, creditsUsed: true, bonusCredits: true },
      }),
      prisma.creditTransaction.create({
        data: {
          type: CreditTransactionType.DEBIT,
          feature,
          amount: cost,
          description,
          metadata: metadata as Prisma.InputJsonValue | undefined,
          organizationId,
          memberId: member.id,
          poolSnapshot: calculatePoolRemaining(pool) - cost,
        },
        select: { id: true },
      }),
    ]);

    return {
      transactionId: transaction.id,
      remaining: calculatePoolRemaining(updatedPool),
    };
  }

  // HARD policy: use interactive transaction with raw SQL conditional UPDATE
  return prisma.$transaction(async (tx) => {
    // Attempt atomic conditional decrement — only succeeds if there is enough budget
    const result = await tx.$queryRaw<{ id: string }[]>`
      UPDATE credit_pools
      SET credits_used = credits_used + ${cost}
      WHERE id = ${pool.id}
        AND credits_used + ${cost} <= credits_total + bonus_credits
      RETURNING id
    `;

    if (result.length === 0) {
      throw new PoolExhaustedError();
    }

    // Read the updated pool before creating the transaction so the snapshot
    // reflects the actual post-debit state rather than a pre-debit estimate.
    const updatedPool = await tx.creditPool.findUnique({
      where: { id: pool.id },
      select: { creditsTotal: true, creditsUsed: true, bonusCredits: true },
    });

    const remaining = updatedPool
      ? calculatePoolRemaining(updatedPool)
      : calculatePoolRemaining(pool) - cost;

    const transaction = await tx.creditTransaction.create({
      data: {
        type: CreditTransactionType.DEBIT,
        feature,
        amount: cost,
        description,
        metadata: metadata as Prisma.InputJsonValue | undefined,
        organizationId,
        memberId: member.id,
        poolSnapshot: remaining,
      },
      select: { id: true },
    });

    return { transactionId: transaction.id, remaining };
  });
}

// ---------------------------------------------------------------------------
// Fractional consumption
// ---------------------------------------------------------------------------

export async function consumeFractionalPooledCredits(
  userId: string,
  organizationId: string,
  feature: CreditFeature,
  {
    unitsTenths,
    description,
    metadata,
  }: {
    unitsTenths: number;
    description?: string;
    metadata?: Prisma.InputJsonValue;
  },
): Promise<{
  transactionId: string | null;
  tokensToDebit: number;
  fractionalTotal: number;
  remaining: number;
}> {
  const normalizedUnits = Math.max(1, Math.floor(unitsTenths));

  // Load pool + member in parallel
  const [pool, member] = await Promise.all([
    prisma.creditPool.findUnique({
      where: { organizationId },
      select: {
        id: true,
        creditsTotal: true,
        creditsUsed: true,
        bonusCredits: true,
        overdraftPolicy: true,
      },
    }),
    prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      select: {
        id: true,
        fractionalUnits: true,
      },
    }),
  ]);

  if (!pool) {
    throw new Error("CREDIT_POOL_NOT_FOUND");
  }
  if (!member) {
    throw new Error("ORGANIZATION_MEMBER_NOT_FOUND");
  }

  const fractionalMap: FractionalUnitsMap =
    member.fractionalUnits !== null &&
    typeof member.fractionalUnits === "object" &&
    !Array.isArray(member.fractionalUnits)
      ? (member.fractionalUnits as FractionalUnitsMap)
      : {};

  const priorUnits = fractionalMap[feature] ?? 0;
  const tokensToDebit = computeFractionalDebit(priorUnits, normalizedUnits);
  const fractionalTotal = priorUnits + normalizedUnits;

  // Accumulator update + pool debit MUST be atomic. If the accumulator
  // advances but the pool debit fails, the user is permanently under-charged
  // with no self-healing path. Wrapping both in a single transaction ensures
  // all-or-nothing semantics.
  if (tokensToDebit > 0) {
    const [, updatedPool, transaction] = await prisma.$transaction([
      prisma.organizationMember.update({
        where: { id: member.id },
        data: {
          fractionalUnits: {
            ...fractionalMap,
            [feature]: fractionalTotal,
          } as Prisma.InputJsonValue,
        },
      }),
      prisma.creditPool.update({
        where: { id: pool.id },
        data: { creditsUsed: { increment: tokensToDebit } },
        select: { creditsTotal: true, creditsUsed: true, bonusCredits: true },
      }),
      prisma.creditTransaction.create({
        data: {
          type: CreditTransactionType.DEBIT,
          feature,
          amount: tokensToDebit,
          description,
          metadata: metadata as Prisma.InputJsonValue | undefined,
          organizationId,
          memberId: member.id,
          poolSnapshot: calculatePoolRemaining(pool) - tokensToDebit,
        },
        select: { id: true },
      }),
    ]);

    return {
      transactionId: transaction.id,
      tokensToDebit,
      fractionalTotal,
      remaining: calculatePoolRemaining(updatedPool),
    };
  }

  // No whole-credit debit this call — persist accumulator and return current remaining.
  const transactionResults = await prisma.$transaction([
    prisma.organizationMember.update({
      where: { id: member.id },
      data: {
        fractionalUnits: {
          ...fractionalMap,
          [feature]: fractionalTotal,
        } as Prisma.InputJsonValue,
      },
    }),
    prisma.creditTransaction.create({
      data: {
        type: CreditTransactionType.DEBIT,
        feature,
        amount: 0,
        description,
        metadata,
        organizationId,
        memberId: member.id,
        poolSnapshot: calculatePoolRemaining(pool),
      },
      select: { id: true },
    }),
  ]);
  const [memberUpdate, attemptTransaction] = transactionResults;
  void memberUpdate;

  return {
    transactionId: attemptTransaction.id,
    tokensToDebit: 0,
    fractionalTotal,
    remaining: calculatePoolRemaining(pool),
  };
}

// ---------------------------------------------------------------------------
// Refund
// ---------------------------------------------------------------------------

export async function refundPooledCredits(
  transactionId: string,
): Promise<void> {
  const transaction = await prisma.creditTransaction.findUnique({
    where: { id: transactionId },
    select: {
      id: true,
      organizationId: true,
      memberId: true,
      amount: true,
      feature: true,
      type: true,
    },
  });

  if (!transaction) {
    return;
  }

  if (transaction.type !== CreditTransactionType.DEBIT) {
    throw new Error(`Cannot refund a ${transaction.type} transaction`);
  }

  if (!transaction.organizationId || !transaction.memberId) {
    throw new Error(
      "Transaction is not a pooled transaction (missing organizationId or memberId)",
    );
  }

  const pool = await prisma.creditPool.findUnique({
    where: { organizationId: transaction.organizationId },
    select: { id: true },
  });

  if (!pool) {
    throw new Error("CREDIT_POOL_NOT_FOUND");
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

    await tx.creditPool.update({
      where: { id: pool.id },
      data: { creditsUsed: { decrement: transaction.amount } },
    });
    await tx.creditTransaction.create({
      data: {
        type: CreditTransactionType.REFUND,
        feature: transaction.feature as CreditFeature,
        amount: transaction.amount,
        description: "Refunded automatically",
        metadata: { refundFor: transactionId } as Prisma.InputJsonValue,
        organizationId: transaction.organizationId,
        memberId: transaction.memberId,
      },
    });
  });
}
