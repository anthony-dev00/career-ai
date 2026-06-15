import {
  CreditTransactionType,
  OverdraftPolicy,
  Prisma,
  prisma,
  type CreditPool,
  type CreditWallet,
} from "@thorneai/db";

type PrismaOrTx = typeof prisma | Prisma.TransactionClient;

export type BillableFeature = "work_simulation" | "cv_analysis" | "speech_session";

const CREDIT_FEATURE_COST: Record<BillableFeature, number> = {
  work_simulation: 4,
  cv_analysis: 1,
  speech_session: 1,
};

type OrganizationBillingConfig = {
  id: string;
  billingModel: "INDIVIDUAL" | "POOLED";
  tokensMonthly: number;
  tokenStartDate: Date;
  tokenEndDate: Date | null;
};

function clampDay(year: number, month: number, day: number) {
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Math.min(day, daysInMonth);
}

function nextResetFromAnchor(anchor: Date, from: Date = new Date()): Date {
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

  const nextMonth = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1),
  );
  const nextResetDay = clampDay(
    nextMonth.getUTCFullYear(),
    nextMonth.getUTCMonth(),
    anchorDay,
  );

  return new Date(
    Date.UTC(
      nextMonth.getUTCFullYear(),
      nextMonth.getUTCMonth(),
      nextResetDay,
    ),
  );
}

function calculatePoolRemaining(pool: Pick<CreditPool, "creditsTotal" | "bonusCredits" | "creditsUsed">) {
  return pool.creditsTotal + pool.bonusCredits - pool.creditsUsed;
}

function calculateWalletRemaining(wallet: Pick<CreditWallet, "creditsMonthly" | "bonusCredits" | "creditsUsed">) {
  return wallet.creditsMonthly + wallet.bonusCredits - wallet.creditsUsed;
}

function normalizeAmountOverride(amountOverride?: number) {
  return typeof amountOverride === "number" &&
    Number.isFinite(amountOverride) &&
    amountOverride >= 0
    ? Math.floor(amountOverride)
    : null;
}

function serializeMetadata(
  metadata?: Prisma.InputJsonValue | Record<string, unknown>,
): Prisma.InputJsonValue | undefined {
  return metadata as Prisma.InputJsonValue | undefined;
}

async function getOrganizationBillingConfig(
  client: PrismaOrTx,
  organizationId: string,
): Promise<OrganizationBillingConfig> {
  const organization = await client.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true,
      billingModel: true,
      tokensMonthly: true,
      tokenStartDate: true,
      tokenEndDate: true,
    },
  });

  if (!organization) {
    throw new Error("ORGANIZATION_NOT_FOUND");
  }

  return {
    id: organization.id,
    billingModel: organization.billingModel,
    tokensMonthly: organization.tokensMonthly ?? 0,
    tokenStartDate: organization.tokenStartDate,
    tokenEndDate: organization.tokenEndDate,
  };
}

async function ensureCreditWallet(options: {
  client: PrismaOrTx;
  userId: string;
  organizationConfig: OrganizationBillingConfig | null;
}): Promise<CreditWallet> {
  const { client, userId, organizationConfig } = options;

  const now = new Date();
  const creditsMonthly = organizationConfig?.tokensMonthly ?? 0;
  const anchor = organizationConfig?.tokenStartDate ?? now;
  const nextResetAt = nextResetFromAnchor(anchor, now);

  return client.creditWallet.upsert({
    where: { userId },
    create: {
      userId,
      creditsMonthly,
      creditsUsed: 0,
      bonusCredits: 0,
      topUpBalanceCents: 0,
      lastResetAt: anchor,
      nextResetAt,
    },
    update: {
      creditsMonthly,
      nextResetAt,
    },
  });
}

async function refreshWalletIfNeeded(options: {
  client: PrismaOrTx;
  wallet: CreditWallet;
  organizationConfig: OrganizationBillingConfig | null;
}): Promise<CreditWallet> {
  const { client, wallet, organizationConfig } = options;

  if (!organizationConfig) {
    return wallet;
  }

  const now = new Date();

  if (organizationConfig.tokenEndDate && now > organizationConfig.tokenEndDate) {
    return client.creditWallet.update({
      where: { id: wallet.id },
      data: {
        creditsMonthly: 0,
        creditsUsed: 0,
        lastResetAt: organizationConfig.tokenEndDate,
        nextResetAt: organizationConfig.tokenEndDate,
      },
    });
  }

  if (wallet.nextResetAt > now) {
    return wallet;
  }

  return client.creditWallet.update({
    where: { id: wallet.id },
    data: {
      creditsUsed: 0,
      creditsMonthly: organizationConfig.tokensMonthly,
      lastResetAt: now,
      nextResetAt: nextResetFromAnchor(organizationConfig.tokenStartDate, now),
    },
  });
}

function assertWalletCanConsume(
  wallet: CreditWallet,
  options?: { allowWhenOverdrawn?: boolean },
) {
  const remaining = calculateWalletRemaining(wallet);
  if (!options?.allowWhenOverdrawn && remaining < 0) {
    throw new Error("INSUFFICIENT_CREDITS");
  }
}

async function consumePooledCredits(options: {
  client: PrismaOrTx;
  userId: string;
  organizationId: string;
  organizationConfig: OrganizationBillingConfig;
  feature: BillableFeature;
  cost: number;
  description?: string;
  metadata?: Prisma.InputJsonValue | Record<string, unknown>;
  gateCheck: boolean;
}): Promise<{ transactionId: string | null; remaining: number }> {
  const {
    client,
    userId,
    organizationId,
    organizationConfig,
    feature,
    cost,
    description,
    metadata,
    gateCheck,
  } = options;

  const [pool, member] = await Promise.all([
    client.creditPool.findUnique({
      where: { organizationId },
      select: {
        id: true,
        creditsTotal: true,
        creditsUsed: true,
        bonusCredits: true,
        overdraftPolicy: true,
      },
    }),
    client.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      select: { id: true },
    }),
  ]);

  if (!pool) {
    throw new Error("CREDIT_POOL_NOT_FOUND");
  }

  if (!member) {
    throw new Error("ORGANIZATION_MEMBER_NOT_FOUND");
  }

  if (gateCheck) {
    const now = new Date();
    if (organizationConfig.tokenEndDate && now > organizationConfig.tokenEndDate) {
      throw new Error("POOL_EXHAUSTED");
    }

    if (pool.overdraftPolicy === OverdraftPolicy.HARD) {
      const remaining = calculatePoolRemaining(pool);
      if (remaining < cost) {
        throw new Error("POOL_EXHAUSTED");
      }
    }
  }

  if (cost === 0) {
    return {
      transactionId: null,
      remaining: calculatePoolRemaining(pool),
    };
  }

  if (pool.overdraftPolicy === OverdraftPolicy.SOFT || !gateCheck) {
    // Caller wraps this in a transaction (see consumeCredits), so both writes
    // are already atomic — no nested $transaction needed (and TransactionClient
    // has no $transaction method anyway).
    const updatedPool = await client.creditPool.update({
      where: { id: pool.id },
      data: { creditsUsed: { increment: cost } },
      select: { creditsTotal: true, creditsUsed: true, bonusCredits: true },
    });
    const transaction = await client.creditTransaction.create({
      data: {
        type: CreditTransactionType.DEBIT,
        feature,
        amount: cost,
        description,
        metadata: serializeMetadata(metadata),
        organizationId,
        memberId: member.id,
        poolSnapshot: calculatePoolRemaining(updatedPool),
      },
      select: { id: true },
    });

    return {
      transactionId: transaction.id,
      remaining: calculatePoolRemaining(updatedPool),
    };
  }

  const result = await client.$queryRaw<{ id: string }[]>`
    UPDATE credit_pools
    SET credits_used = credits_used + ${cost}
    WHERE id = ${pool.id}
      AND credits_used + ${cost} <= credits_total + bonus_credits
    RETURNING id
  `;

  if (result.length === 0) {
    throw new Error("POOL_EXHAUSTED");
  }

  const updatedPool = await client.creditPool.findUnique({
    where: { id: pool.id },
    select: { creditsTotal: true, creditsUsed: true, bonusCredits: true },
  });

  const remaining = updatedPool
    ? calculatePoolRemaining(updatedPool)
    : calculatePoolRemaining(pool) - cost;

  const transaction = await client.creditTransaction.create({
    data: {
      type: CreditTransactionType.DEBIT,
      feature,
      amount: cost,
      description,
      metadata: serializeMetadata(metadata),
      organizationId,
      memberId: member.id,
      poolSnapshot: remaining,
    },
    select: { id: true },
  });

  return {
    transactionId: transaction.id,
    remaining,
  };
}

async function consumeIndividualCredits(options: {
  client: PrismaOrTx;
  userId: string;
  organizationConfig: OrganizationBillingConfig | null;
  feature: BillableFeature;
  cost: number;
  description?: string;
  metadata?: Prisma.InputJsonValue | Record<string, unknown>;
  allowWhenOverdrawn: boolean;
}): Promise<{ transactionId: string | null; remaining: number }> {
  const {
    client,
    userId,
    organizationConfig,
    feature,
    cost,
    description,
    metadata,
    allowWhenOverdrawn,
  } = options;

  const baseWallet = await ensureCreditWallet({
    client,
    userId,
    organizationConfig,
  });

  if (cost === 0) {
    const refreshed = await refreshWalletIfNeeded({
      client,
      wallet: baseWallet,
      organizationConfig,
    });
    assertWalletCanConsume(refreshed, { allowWhenOverdrawn });
    return {
      transactionId: null,
      remaining: calculateWalletRemaining(refreshed),
    };
  }

  const walletRecord = await client.creditWallet.findUnique({
    where: { id: baseWallet.id },
  });

  if (!walletRecord) {
    throw new Error("WALLET_NOT_INITIALISED");
  }

  const normalizedWallet = await refreshWalletIfNeeded({
    client,
    wallet: walletRecord,
    organizationConfig,
  });
  assertWalletCanConsume(normalizedWallet, { allowWhenOverdrawn });

  const updatedWallet = await client.creditWallet.update({
    where: { id: normalizedWallet.id },
    data: { creditsUsed: { increment: cost } },
  });

  const transaction = await client.creditTransaction.create({
    data: {
      walletId: updatedWallet.id,
      type: CreditTransactionType.DEBIT,
      feature,
      amount: cost,
      description,
      metadata: serializeMetadata(metadata),
    },
    select: { id: true },
  });

  return {
    transactionId: transaction.id,
    remaining: calculateWalletRemaining(updatedWallet),
  };
}

export async function consumeCredits(options: {
  userId: string;
  organizationId: string | null;
  feature: BillableFeature;
  description?: string;
  metadata?: Prisma.InputJsonValue | Record<string, unknown>;
  amountOverride?: number;
  allowWhenOverdrawn?: boolean;
  client?: PrismaOrTx;
}): Promise<{ transactionId: string | null; remaining: number }> {
  const run = async (client: PrismaOrTx) => {
    const normalizedOverride = normalizeAmountOverride(options.amountOverride);
    const cost = normalizedOverride ?? CREDIT_FEATURE_COST[options.feature] ?? 0;
    const allowWhenOverdrawn = options.allowWhenOverdrawn ?? false;

    const organizationConfig = options.organizationId
      ? await getOrganizationBillingConfig(client, options.organizationId)
      : null;

    if (
      organizationConfig?.billingModel === "POOLED" &&
      options.organizationId
    ) {
      return consumePooledCredits({
        client,
        userId: options.userId,
        organizationId: options.organizationId,
        organizationConfig,
        feature: options.feature,
        cost,
        description: options.description,
        metadata: options.metadata,
        gateCheck: !allowWhenOverdrawn,
      });
    }

    return consumeIndividualCredits({
      client,
      userId: options.userId,
      organizationConfig,
      feature: options.feature,
      cost,
      description: options.description,
      metadata: options.metadata,
      allowWhenOverdrawn,
    });
  };

  if (options.client) {
    return run(options.client);
  }

  return prisma.$transaction(async (tx) => run(tx));
}

export function normalizeErrorForLogging(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    const withCode = error as Error & { code?: string };
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
      code: withCode.code,
    };
  }

  return { message: String(error) };
}
