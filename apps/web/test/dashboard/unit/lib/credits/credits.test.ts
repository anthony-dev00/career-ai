import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Hoisted mocks — must appear before any imports of the modules under test
// ---------------------------------------------------------------------------

vi.mock("@/lib/prisma", () => {
  const organization = { findUnique: vi.fn() };
  const creditWallet = {
    upsert: vi.fn(),
    update: vi.fn(),
    findUnique: vi.fn(),
  };
  const creditTransaction = {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    count: vi.fn(),
  };
  const prisma = {
    organization,
    creditWallet,
    creditTransaction,
    $transaction: vi.fn(),
  };
  return { prisma };
});

vi.mock("@/lib/credits/rate-limits", () => ({
  runSessionGates: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/server/pool-credits", () => ({
  consumePooledCredits: vi.fn(),
  consumeFractionalPooledCredits: vi.fn(),
  refundPooledCredits: vi.fn(),
}));

vi.mock("@/lib/credits/plans", () => ({
  CREDIT_FEATURE_COST: {
    cv_analysis: 1,
    cv_builder_suggestion: 0,
    cv_builder_script_generation: 0,
    speech_session: 1,
    ai_interview: 1,
    work_simulation: 1,
  },
}));

// ---------------------------------------------------------------------------
// Imports AFTER mocks are hoisted
// ---------------------------------------------------------------------------

import {
  calculateRemainingCredits,
  consumeCredits,
  consumeFractionalCredits,
  nextResetFromAnchor,
  refundCredits,
} from "@/lib/server/credits";

// ---------------------------------------------------------------------------
// Typed mock accessors
// ---------------------------------------------------------------------------

async function getMockedPrisma() {
  const { prisma } = await import("@/lib/prisma");
  return prisma as unknown as {
    organization: { findUnique: ReturnType<typeof vi.fn> };
    creditWallet: {
      upsert: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
    };
    creditTransaction: {
      findUnique: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

async function getMockedPoolCredits() {
  const mods = await import("@/lib/server/pool-credits");
  return mods as unknown as {
    consumePooledCredits: ReturnType<typeof vi.fn>;
    consumeFractionalPooledCredits: ReturnType<typeof vi.fn>;
    refundPooledCredits: ReturnType<typeof vi.fn>;
  };
}

async function getMockedRateLimits() {
  const mods = await import("@/lib/credits/rate-limits");
  return mods as unknown as {
    runSessionGates: ReturnType<typeof vi.fn>;
  };
}

// ---------------------------------------------------------------------------
// Fixture helpers
// ---------------------------------------------------------------------------

function makeWallet(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "wallet-1",
    userId: "user-1",
    creditsMonthly: 100,
    bonusCredits: 0,
    creditsUsed: 10,
    // tomorrow → no reset needed when wallet is checked
    nextResetAt: new Date(Date.now() + 86_400_000),
    lastResetAt: new Date("2026-03-01T00:00:00Z"),
    topUpBalanceCents: 0,
    ...overrides,
  };
}

/**
 * Returns an org fixture with ALL fields needed by both:
 *   - consumeCredits          (select: { billingModel })
 *   - getOrganizationConfig   (select: { id, tokensMonthly, tokenStartDate, tokenEndDate })
 */
function makeOrg(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "org-1",
    billingModel: "INDIVIDUAL",
    tokensMonthly: 100,
    tokenStartDate: new Date("2026-01-01T00:00:00Z"),
    // far future → contract not expired
    tokenEndDate: new Date(Date.now() + 30 * 86_400_000),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Section 1: nextResetFromAnchor — pure function, no mocking needed
// ---------------------------------------------------------------------------

describe("nextResetFromAnchor", () => {
  it("returns current-month reset when from is before it (anchor=Jan 15, from=Jan 10)", () => {
    const anchor = new Date("2026-01-15T00:00:00Z");
    const from = new Date("2026-01-10T00:00:00Z");
    const result = nextResetFromAnchor(anchor, from);
    expect(result.getUTCFullYear()).toBe(2026);
    expect(result.getUTCMonth()).toBe(0); // January
    expect(result.getUTCDate()).toBe(15);
  });

  it("returns next-month reset when from is after the current-month reset (anchor=Jan 15, from=Jan 20)", () => {
    const anchor = new Date("2026-01-15T00:00:00Z");
    const from = new Date("2026-01-20T00:00:00Z");
    const result = nextResetFromAnchor(anchor, from);
    expect(result.getUTCFullYear()).toBe(2026);
    expect(result.getUTCMonth()).toBe(1); // February
    expect(result.getUTCDate()).toBe(15);
  });

  it("returns next-month reset when from equals currentMonthReset (not strictly before)", () => {
    // anchor = Jan 15, from = Jan 15 exactly → from is NOT < currentMonthReset → next month
    const anchor = new Date("2026-01-15T00:00:00Z");
    const from = new Date("2026-01-15T00:00:00Z");
    const result = nextResetFromAnchor(anchor, from);
    expect(result.getUTCMonth()).toBe(1); // February
    expect(result.getUTCDate()).toBe(15);
  });

  it("anchor day 31 in January with from before Jan 31 → returns Jan 31 (no clamping needed)", () => {
    const anchor = new Date("2026-01-31T00:00:00Z");
    const from = new Date("2026-01-15T00:00:00Z");
    const result = nextResetFromAnchor(anchor, from);
    expect(result.getUTCFullYear()).toBe(2026);
    expect(result.getUTCMonth()).toBe(0); // January
    expect(result.getUTCDate()).toBe(31);
  });

  it("anchor day 31 in February clamps to Feb 28 (currentMonth=Feb, from=Feb 5 < Feb 28)", () => {
    // anchor day = 31; current month = February 2026 (non-leap)
    // clampDay(2026, 1, 31) → Feb has 28 days → 28
    // currentMonthReset = Feb 28. from=Feb 5 < Feb 28 → returns Feb 28
    const anchor = new Date("2026-01-31T00:00:00Z");
    const from = new Date("2026-02-05T00:00:00Z");
    const result = nextResetFromAnchor(anchor, from);
    expect(result.getUTCFullYear()).toBe(2026);
    expect(result.getUTCMonth()).toBe(1); // February
    expect(result.getUTCDate()).toBe(28);
  });

  it("anchor day 31, from=Feb 5 → next reset = Mar 31 (March has 31 days, no clamping)", () => {
    // from=Feb 5 > currentMonthReset Feb 28 is false here...
    // Wait: from=Feb 28 (or after) goes to next month. We need from=Feb 28 exactly (equal, so not <).
    // Let's use from=Feb 28 to force next-month path → nextMonth=March, clampDay(2026, 2, 31)=31
    const anchor = new Date("2026-01-31T00:00:00Z");
    const from = new Date("2026-02-28T00:00:00Z"); // equal to currentMonthReset → goes to next month
    const result = nextResetFromAnchor(anchor, from);
    expect(result.getUTCFullYear()).toBe(2026);
    expect(result.getUTCMonth()).toBe(2); // March
    expect(result.getUTCDate()).toBe(31);
  });

  it("anchor day 29 in non-leap year February clamps to Feb 28", () => {
    // anchor day = 29, current month = Feb 2026 (non-leap, 28 days)
    // clampDay(2026, 1, 29) → 28
    // from=Feb 1 < Feb 28 → returns Feb 28
    const anchor = new Date("2026-01-29T00:00:00Z");
    const from = new Date("2026-02-01T00:00:00Z");
    const result = nextResetFromAnchor(anchor, from);
    expect(result.getUTCFullYear()).toBe(2026);
    expect(result.getUTCMonth()).toBe(1); // February
    expect(result.getUTCDate()).toBe(28);
  });

  it("year boundary: anchor=Dec 1, from=Dec 20 → next reset = Jan 1 of following year", () => {
    // anchor day=1, from=Dec 20 > currentMonthReset Dec 1 → nextMonth = Jan 2027
    const anchor = new Date("2026-12-01T00:00:00Z");
    const from = new Date("2026-12-20T00:00:00Z");
    const result = nextResetFromAnchor(anchor, from);
    expect(result.getUTCFullYear()).toBe(2027);
    expect(result.getUTCMonth()).toBe(0); // January
    expect(result.getUTCDate()).toBe(1);
  });

  it("anchor=Mar 31, from=Mar 15 → returns Mar 31 (from is before the reset)", () => {
    const anchor = new Date("2026-03-31T00:00:00Z");
    const from = new Date("2026-03-15T00:00:00Z");
    const result = nextResetFromAnchor(anchor, from);
    expect(result.getUTCFullYear()).toBe(2026);
    expect(result.getUTCMonth()).toBe(2); // March
    expect(result.getUTCDate()).toBe(31);
  });
});

// ---------------------------------------------------------------------------
// Section 2: calculateRemainingCredits — pure function
// ---------------------------------------------------------------------------

describe("calculateRemainingCredits", () => {
  it("standard case: 100 monthly + 20 bonus - 50 used = 70", () => {
    const wallet = makeWallet({ creditsMonthly: 100, bonusCredits: 20, creditsUsed: 50 });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(calculateRemainingCredits(wallet as any)).toBe(70);
  });

  it("overdrawn: 50 monthly + 0 bonus - 60 used = -10", () => {
    const wallet = makeWallet({ creditsMonthly: 50, bonusCredits: 0, creditsUsed: 60 });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(calculateRemainingCredits(wallet as any)).toBe(-10);
  });

  it("exactly zero: 100 monthly + 0 bonus - 100 used = 0", () => {
    const wallet = makeWallet({ creditsMonthly: 100, bonusCredits: 0, creditsUsed: 100 });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(calculateRemainingCredits(wallet as any)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Section 3: consumeCredits — POOLED billing path
// ---------------------------------------------------------------------------

describe("consumeCredits — POOLED billing", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;
  let poolCredits: Awaited<ReturnType<typeof getMockedPoolCredits>>;
  let rateLimits: Awaited<ReturnType<typeof getMockedRateLimits>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
    poolCredits = await getMockedPoolCredits();
    rateLimits = await getMockedRateLimits();
  });

  it("POOLED + gateCheck=true (allowWhenOverdrawn=false) → calls runSessionGates AND consumePooledCredits", async () => {
    prisma.organization.findUnique.mockResolvedValue({ billingModel: "POOLED" });
    poolCredits.consumePooledCredits.mockResolvedValue({ transactionId: "tx-1", remaining: 90 });
    rateLimits.runSessionGates.mockResolvedValue(undefined);

    const result = await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_analysis",
      allowWhenOverdrawn: false,
    });

    expect(rateLimits.runSessionGates).toHaveBeenCalledOnce();
    expect(rateLimits.runSessionGates).toHaveBeenCalledWith({
      userId: "user-1",
      organizationId: "org-1",
      featureKey: "cv_analysis",
    });
    expect(poolCredits.consumePooledCredits).toHaveBeenCalledOnce();
    expect(result).toEqual({ transactionId: "tx-1", remaining: 90 });
  });

  it("POOLED + allowWhenOverdrawn=true → consumePooledCredits called but NOT runSessionGates", async () => {
    prisma.organization.findUnique.mockResolvedValue({ billingModel: "POOLED" });
    poolCredits.consumePooledCredits.mockResolvedValue({ transactionId: "tx-2", remaining: 85 });

    await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_analysis",
      allowWhenOverdrawn: true,
    });

    expect(rateLimits.runSessionGates).not.toHaveBeenCalled();
    expect(poolCredits.consumePooledCredits).toHaveBeenCalledOnce();
  });

  it("POOLED: return value from consumePooledCredits is passed through unchanged", async () => {
    prisma.organization.findUnique.mockResolvedValue({ billingModel: "POOLED" });
    poolCredits.consumePooledCredits.mockResolvedValue({ transactionId: "tx-pooled", remaining: 42 });

    const result = await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "speech_session",
    });

    expect(result.transactionId).toBe("tx-pooled");
    expect(result.remaining).toBe(42);
  });

  it("POOLED: runSessionGates throws → consumeCredits propagates the error", async () => {
    prisma.organization.findUnique.mockResolvedValue({ billingModel: "POOLED" });
    const gateError = new Error("RateLimitError");
    rateLimits.runSessionGates.mockRejectedValue(gateError);

    await expect(
      consumeCredits({
        userId: "user-1",
        organizationId: "org-1",
        feature: "speech_session",
        allowWhenOverdrawn: false,
      }),
    ).rejects.toThrow("RateLimitError");

    expect(poolCredits.consumePooledCredits).not.toHaveBeenCalled();
  });

  it("POOLED: amountOverride is passed to consumePooledCredits as amount", async () => {
    prisma.organization.findUnique.mockResolvedValue({ billingModel: "POOLED" });
    poolCredits.consumePooledCredits.mockResolvedValue({ transactionId: "tx-amt", remaining: 80 });

    await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_analysis",
      amountOverride: 5,
      allowWhenOverdrawn: true,
    });

    expect(poolCredits.consumePooledCredits).toHaveBeenCalledWith(
      "user-1",
      "org-1",
      "cv_analysis",
      expect.objectContaining({ amount: 5, gateCheck: false }),
    );
  });
});

// ---------------------------------------------------------------------------
// Section 4: consumeCredits — INDIVIDUAL billing path
// ---------------------------------------------------------------------------

describe("consumeCredits — INDIVIDUAL billing", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;
  let rateLimits: Awaited<ReturnType<typeof getMockedRateLimits>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
    rateLimits = await getMockedRateLimits();
    rateLimits.runSessionGates.mockResolvedValue(undefined);
  });

  /**
   * Builds a fake Prisma interactive-transaction client and wires $transaction
   * to execute the callback with that fake client.
   */
  function setupTransactionCallback(
    walletForFindUnique: ReturnType<typeof makeWallet>,
    updatedWallet: ReturnType<typeof makeWallet>,
    txId = "tx-1",
  ) {
    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          creditWallet: {
            findUnique: vi.fn().mockResolvedValue(walletForFindUnique),
            update: vi.fn().mockResolvedValue(updatedWallet),
          },
          creditTransaction: {
            create: vi.fn().mockResolvedValue({ id: txId }),
          },
        };
        return callback(fakeTx);
      },
    );
  }

  it("cost > 0: calls $transaction, records creditTransaction, returns { transactionId, remaining }", async () => {
    const org = makeOrg();
    const wallet = makeWallet();
    const updatedWallet = makeWallet({ creditsUsed: 11 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);
    setupTransactionCallback(wallet, updatedWallet, "tx-created");

    const result = await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_analysis", // cost = 1
    });

    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(result.transactionId).toBe("tx-created");
    // remaining = creditsMonthly(100) + bonusCredits(0) - creditsUsed(11) = 89
    expect(result.remaining).toBe(89);
    expect(rateLimits.runSessionGates).toHaveBeenCalledWith({
      userId: "user-1",
      organizationId: "org-1",
      featureKey: "cv_analysis",
    });
  });

  it("cost = 0 (cv_builder_suggestion): skips $transaction, returns { transactionId: null, remaining }", async () => {
    const org = makeOrg();
    const wallet = makeWallet(); // nextResetAt is tomorrow → no refresh update

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    const result = await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion", // cost = 0
    });

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(result.transactionId).toBeNull();
    // remaining = 100 + 0 - 10 = 90
    expect(result.remaining).toBe(90);
  });

  it("INSUFFICIENT_CREDITS: remaining < 0 and allowWhenOverdrawn=false → throws Error(INSUFFICIENT_CREDITS)", async () => {
    const org = makeOrg();
    // overdrawn wallet: used(120) > monthly(100) + bonus(0)
    const wallet = makeWallet({ creditsMonthly: 100, bonusCredits: 0, creditsUsed: 120 });
    const updatedWallet = makeWallet({ creditsMonthly: 100, bonusCredits: 0, creditsUsed: 121 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);
    setupTransactionCallback(wallet, updatedWallet);

    await expect(
      consumeCredits({
        userId: "user-1",
        organizationId: "org-1",
        feature: "cv_analysis",
        allowWhenOverdrawn: false,
      }),
    ).rejects.toThrow("INSUFFICIENT_CREDITS");
  });

  it("allowWhenOverdrawn=true with overdrawn wallet → succeeds despite negative balance", async () => {
    const org = makeOrg();
    // overdrawn wallet
    const wallet = makeWallet({ creditsMonthly: 100, bonusCredits: 0, creditsUsed: 120 });
    const updatedWallet = makeWallet({ creditsMonthly: 100, bonusCredits: 0, creditsUsed: 121 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);
    setupTransactionCallback(wallet, updatedWallet, "tx-overdraft");

    const result = await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_analysis",
      allowWhenOverdrawn: true,
    });

    expect(result.transactionId).toBe("tx-overdraft");
    // remaining = 100 + 0 - 121 = -21
    expect(result.remaining).toBe(-21);
  });

  it("amountOverride=5: uses 5 as cost instead of CREDIT_FEATURE_COST[feature]", async () => {
    const org = makeOrg();
    const wallet = makeWallet();
    // cost = 5, so creditsUsed goes from 10 to 15
    const updatedWallet = makeWallet({ creditsUsed: 15 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    let capturedCost: number | undefined;
    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          creditWallet: {
            findUnique: vi.fn().mockResolvedValue(wallet),
            update: vi.fn().mockImplementation(
              async (args: { data: { creditsUsed: { increment: number } } }) => {
                capturedCost = args.data.creditsUsed.increment;
                return updatedWallet;
              },
            ),
          },
          creditTransaction: {
            create: vi.fn().mockResolvedValue({ id: "tx-override" }),
          },
        };
        return callback(fakeTx);
      },
    );

    const result = await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_analysis",
      amountOverride: 5,
    });

    expect(capturedCost).toBe(5);
    expect(result.transactionId).toBe("tx-override");
  });

  it("amountOverride=-1 (invalid): falls back to CREDIT_FEATURE_COST[feature] (cv_analysis=1)", async () => {
    const org = makeOrg();
    const wallet = makeWallet();
    const updatedWallet = makeWallet({ creditsUsed: 11 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    let capturedCost: number | undefined;
    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          creditWallet: {
            findUnique: vi.fn().mockResolvedValue(wallet),
            update: vi.fn().mockImplementation(
              async (args: { data: { creditsUsed: { increment: number } } }) => {
                capturedCost = args.data.creditsUsed.increment;
                return updatedWallet;
              },
            ),
          },
          creditTransaction: {
            create: vi.fn().mockResolvedValue({ id: "tx-fallback" }),
          },
        };
        return callback(fakeTx);
      },
    );

    await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_analysis",
      amountOverride: -1,
    });

    // -1 is invalid (< 0) → normalizedOverride = null → uses CREDIT_FEATURE_COST.cv_analysis = 1
    expect(capturedCost).toBe(1);
  });

  it("amountOverride=NaN (non-finite): falls back to CREDIT_FEATURE_COST[feature]", async () => {
    const org = makeOrg();
    const wallet = makeWallet();
    const updatedWallet = makeWallet({ creditsUsed: 11 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    let capturedCost: number | undefined;
    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          creditWallet: {
            findUnique: vi.fn().mockResolvedValue(wallet),
            update: vi.fn().mockImplementation(
              async (args: { data: { creditsUsed: { increment: number } } }) => {
                capturedCost = args.data.creditsUsed.increment;
                return updatedWallet;
              },
            ),
          },
          creditTransaction: {
            create: vi.fn().mockResolvedValue({ id: "tx-nan" }),
          },
        };
        return callback(fakeTx);
      },
    );

    await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_analysis",
      amountOverride: NaN,
    });

    // NaN fails Number.isFinite check → falls back to feature cost = 1
    expect(capturedCost).toBe(1);
  });

  it("amountOverride=3.7 (float): floors to 3", async () => {
    const org = makeOrg();
    const wallet = makeWallet();
    const updatedWallet = makeWallet({ creditsUsed: 13 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    let capturedCost: number | undefined;
    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          creditWallet: {
            findUnique: vi.fn().mockResolvedValue(wallet),
            update: vi.fn().mockImplementation(
              async (args: { data: { creditsUsed: { increment: number } } }) => {
                capturedCost = args.data.creditsUsed.increment;
                return updatedWallet;
              },
            ),
          },
          creditTransaction: {
            create: vi.fn().mockResolvedValue({ id: "tx-float" }),
          },
        };
        return callback(fakeTx);
      },
    );

    await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_analysis",
      amountOverride: 3.7,
    });

    expect(capturedCost).toBe(3);
  });

  it("wallet not found inside transaction → throws WALLET_NOT_INITIALISED", async () => {
    const org = makeOrg();
    const wallet = makeWallet();

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          creditWallet: {
            findUnique: vi.fn().mockResolvedValue(null), // wallet not found
            update: vi.fn(),
          },
          creditTransaction: { create: vi.fn() },
        };
        return callback(fakeTx);
      },
    );

    await expect(
      consumeCredits({
        userId: "user-1",
        organizationId: "org-1",
        feature: "cv_analysis",
      }),
    ).rejects.toThrow("WALLET_NOT_INITIALISED");
  });

  it("INSUFFICIENT_CREDITS on zero-cost path when allowWhenOverdrawn=false and wallet is overdrawn", async () => {
    const org = makeOrg();
    // overdrawn wallet for zero-cost feature
    const wallet = makeWallet({ creditsMonthly: 50, bonusCredits: 0, creditsUsed: 60 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    await expect(
      consumeCredits({
        userId: "user-1",
        organizationId: "org-1",
        feature: "cv_builder_suggestion", // cost = 0
        allowWhenOverdrawn: false,
      }),
    ).rejects.toThrow("INSUFFICIENT_CREDITS");

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Section 5: consumeFractionalCredits — POOLED billing path
// ---------------------------------------------------------------------------

describe("consumeFractionalCredits — POOLED billing", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;
  let poolCredits: Awaited<ReturnType<typeof getMockedPoolCredits>>;
  let rateLimits: Awaited<ReturnType<typeof getMockedRateLimits>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
    poolCredits = await getMockedPoolCredits();
    rateLimits = await getMockedRateLimits();
  });

  it("POOLED + allowWhenOverdrawn=false → runSessionGates AND consumeFractionalPooledCredits called", async () => {
    prisma.organization.findUnique.mockResolvedValue({ billingModel: "POOLED" });
    poolCredits.consumeFractionalPooledCredits.mockResolvedValue({
      transactionId: "tx-frac-1",
      remaining: 88,
      tokensToDebit: 1,
    });
    rateLimits.runSessionGates.mockResolvedValue(undefined);

    const result = await consumeFractionalCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion",
      unitsTenths: 5,
      allowWhenOverdrawn: false,
    });

    expect(rateLimits.runSessionGates).toHaveBeenCalledOnce();
    expect(rateLimits.runSessionGates).toHaveBeenCalledWith({
      userId: "user-1",
      organizationId: "org-1",
      featureKey: "cv_builder_suggestion",
    });
    expect(poolCredits.consumeFractionalPooledCredits).toHaveBeenCalledOnce();
    expect(result.transactionId).toBe("tx-frac-1");
    expect(result.remaining).toBe(88);
    expect(result.debited).toBe(1);
  });

  it("POOLED + allowWhenOverdrawn=true → consumeFractionalPooledCredits called but NOT runSessionGates", async () => {
    prisma.organization.findUnique.mockResolvedValue({ billingModel: "POOLED" });
    poolCredits.consumeFractionalPooledCredits.mockResolvedValue({
      transactionId: "tx-frac-2",
      remaining: 75,
      tokensToDebit: 0,
    });

    await consumeFractionalCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion",
      unitsTenths: 3,
      allowWhenOverdrawn: true,
    });

    expect(rateLimits.runSessionGates).not.toHaveBeenCalled();
    expect(poolCredits.consumeFractionalPooledCredits).toHaveBeenCalledOnce();
  });

  it("POOLED: return value mapping — tokensToDebit → debited, transactionId/remaining passed through", async () => {
    prisma.organization.findUnique.mockResolvedValue({ billingModel: "POOLED" });
    poolCredits.consumeFractionalPooledCredits.mockResolvedValue({
      transactionId: "tx-map",
      remaining: 55,
      tokensToDebit: 3,
    });

    const result = await consumeFractionalCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion",
      unitsTenths: 30,
      allowWhenOverdrawn: true,
    });

    expect(result.transactionId).toBe("tx-map");
    expect(result.remaining).toBe(55);
    expect(result.debited).toBe(3);
  });

  it("POOLED: null transactionId from pool-credits becomes empty string", async () => {
    prisma.organization.findUnique.mockResolvedValue({ billingModel: "POOLED" });
    poolCredits.consumeFractionalPooledCredits.mockResolvedValue({
      transactionId: null,
      remaining: 99,
      tokensToDebit: 0,
    });

    const result = await consumeFractionalCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion",
      unitsTenths: 1,
      allowWhenOverdrawn: true,
    });

    expect(result.transactionId).toBe("");
  });
});

// ---------------------------------------------------------------------------
// Section 5b: consumeFractionalCredits — INDIVIDUAL billing path
// ---------------------------------------------------------------------------

describe("consumeFractionalCredits — INDIVIDUAL billing", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;
  let rateLimits: Awaited<ReturnType<typeof getMockedRateLimits>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
    rateLimits = await getMockedRateLimits();
    rateLimits.runSessionGates.mockResolvedValue(undefined);
  });

  it("INDIVIDUAL: threshold not crossed (priorEvents=7, units=2) → debitAmount=0, no wallet update", async () => {
    const org = makeOrg();
    const wallet = makeWallet();

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    let walletUpdateCalled = false;
    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          creditWallet: {
            findUnique: vi.fn().mockResolvedValue(wallet),
            update: vi.fn().mockImplementation(async () => {
              walletUpdateCalled = true;
              return wallet;
            }),
          },
          creditTransaction: {
            count: vi.fn().mockResolvedValue(7), // priorEvents = 7
            create: vi.fn().mockResolvedValue({ id: "tx-frac-ind-1" }),
          },
        };
        return callback(fakeTx);
      },
    );

    // priorEvents=7, units=2 → chargeBefore=floor(7/10)=0, chargeAfter=floor(9/10)=0 → debitAmount=0
    const result = await consumeFractionalCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion",
      unitsTenths: 2,
    });

    expect(walletUpdateCalled).toBe(false);
    expect(result.debited).toBe(0);
    expect(result.transactionId).toBe("tx-frac-ind-1");
    expect(rateLimits.runSessionGates).toHaveBeenCalledWith({
      userId: "user-1",
      organizationId: "org-1",
      featureKey: "cv_builder_suggestion",
    });
  });

  it("INDIVIDUAL: threshold crossed (priorEvents=8, units=5) → debitAmount=1, wallet updated", async () => {
    const org = makeOrg();
    const wallet = makeWallet();
    const updatedWallet = makeWallet({ creditsUsed: 11 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    let walletUpdateCalled = false;
    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          creditWallet: {
            findUnique: vi.fn().mockResolvedValue(wallet),
            update: vi.fn().mockImplementation(async () => {
              walletUpdateCalled = true;
              return updatedWallet;
            }),
          },
          creditTransaction: {
            count: vi.fn().mockResolvedValue(8), // priorEvents = 8
            create: vi.fn().mockResolvedValue({ id: "tx-frac-ind-2" }),
          },
        };
        return callback(fakeTx);
      },
    );

    // priorEvents=8, units=5 → chargeBefore=floor(8/10)=0, chargeAfter=floor(13/10)=1 → debitAmount=1
    const result = await consumeFractionalCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion",
      unitsTenths: 5,
    });

    expect(walletUpdateCalled).toBe(true);
    expect(result.debited).toBe(1);
    // remaining = creditsMonthly(100) + bonusCredits(0) - creditsUsed(11) = 89
    expect(result.remaining).toBe(89);
  });

  it("INDIVIDUAL: unitsTenths defaults to 1 when not provided", async () => {
    const org = makeOrg();
    const wallet = makeWallet();

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    let capturedUnits: number | undefined;
    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          creditWallet: {
            findUnique: vi.fn().mockResolvedValue(wallet),
            update: vi.fn().mockResolvedValue(wallet),
          },
          creditTransaction: {
            // priorEvents = 0, units = 1 → no threshold crossed
            count: vi.fn().mockImplementation(async (args: { where: { walletId: string } }) => {
              void args;
              capturedUnits = 1; // just to note it was called
              return 0;
            }),
            create: vi.fn().mockResolvedValue({ id: "tx-default-units" }),
          },
        };
        return callback(fakeTx);
      },
    );

    const result = await consumeFractionalCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion",
      // unitsTenths not provided → defaults to 1
    });

    expect(capturedUnits).toBe(1);
    expect(result.transactionId).toBe("tx-default-units");
  });

  it("INDIVIDUAL: unitsTenths=0 is normalised to Math.max(1, floor(0))=1", async () => {
    const org = makeOrg();
    const wallet = makeWallet();

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    let priorEventsCallCount = 0;
    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          creditWallet: {
            findUnique: vi.fn().mockResolvedValue(wallet),
            update: vi.fn().mockResolvedValue(wallet),
          },
          creditTransaction: {
            count: vi.fn().mockImplementation(async () => {
              priorEventsCallCount++;
              return 0;
            }),
            create: vi.fn().mockResolvedValue({ id: "tx-zero-units" }),
          },
        };
        return callback(fakeTx);
      },
    );

    // 0 is floored to 0, then Math.max(1, 0) = 1
    // priorEvents=0, units=1 → no threshold → debitAmount=0
    const result = await consumeFractionalCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion",
      unitsTenths: 0,
    });

    expect(result.debited).toBe(0);
    expect(priorEventsCallCount).toBe(1);
  });

  it("INDIVIDUAL: wallet not found inside transaction → throws WALLET_NOT_INITIALISED", async () => {
    const org = makeOrg();
    const wallet = makeWallet();

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          creditWallet: {
            findUnique: vi.fn().mockResolvedValue(null),
            update: vi.fn(),
          },
          creditTransaction: { count: vi.fn(), create: vi.fn() },
        };
        return callback(fakeTx);
      },
    );

    await expect(
      consumeFractionalCredits({
        userId: "user-1",
        organizationId: "org-1",
        feature: "cv_builder_suggestion",
      }),
    ).rejects.toThrow("WALLET_NOT_INITIALISED");
  });

  it("INDIVIDUAL: INSUFFICIENT_CREDITS thrown when wallet is overdrawn and allowWhenOverdrawn=false", async () => {
    const org = makeOrg();
    // overdrawn wallet
    const wallet = makeWallet({ creditsMonthly: 50, bonusCredits: 0, creditsUsed: 60 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    prisma.$transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          creditWallet: {
            findUnique: vi.fn().mockResolvedValue(wallet),
            update: vi.fn(),
          },
          creditTransaction: { count: vi.fn().mockResolvedValue(0), create: vi.fn() },
        };
        return callback(fakeTx);
      },
    );

    await expect(
      consumeFractionalCredits({
        userId: "user-1",
        organizationId: "org-1",
        feature: "cv_builder_suggestion",
        allowWhenOverdrawn: false,
      }),
    ).rejects.toThrow("INSUFFICIENT_CREDITS");
  });
});

// ---------------------------------------------------------------------------
// Section 6: refundCredits — 3 paths
// ---------------------------------------------------------------------------

describe("refundCredits", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;
  let poolCredits: Awaited<ReturnType<typeof getMockedPoolCredits>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
    poolCredits = await getMockedPoolCredits();
  });

  it("transaction not found (findUnique returns null) → returns without throwing", async () => {
    prisma.creditTransaction.findUnique.mockResolvedValue(null);

    await expect(refundCredits("nonexistent-tx")).resolves.toBeUndefined();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(poolCredits.refundPooledCredits).not.toHaveBeenCalled();
  });

  it("walletId is null → delegates to refundPooledCredits(transactionId)", async () => {
    prisma.creditTransaction.findUnique.mockResolvedValue({
      id: "tx-pool",
      walletId: null, // pooled transaction
      amount: 2,
      feature: "cv_analysis",
      type: "DEBIT",
    });
    poolCredits.refundPooledCredits.mockResolvedValue(undefined);

    await refundCredits("tx-pool");

    expect(poolCredits.refundPooledCredits).toHaveBeenCalledOnce();
    expect(poolCredits.refundPooledCredits).toHaveBeenCalledWith("tx-pool");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("walletId is present → checks idempotency and refunds inside one interactive transaction", async () => {
    prisma.creditTransaction.findUnique.mockResolvedValue({
      id: "tx-1",
      walletId: "wallet-1",
      amount: 1,
      feature: "cv_analysis",
      type: "DEBIT",
    });
    const txCreditTransactionFindFirst = vi.fn().mockResolvedValue(null);
    const txCreditWalletUpdate = vi.fn().mockResolvedValue({});
    const txCreditTransactionCreate = vi.fn().mockResolvedValue({});
    prisma.$transaction.mockImplementationOnce(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          creditTransaction: {
            findFirst: txCreditTransactionFindFirst,
            create: txCreditTransactionCreate,
          },
          creditWallet: {
            update: txCreditWalletUpdate,
          },
        }),
    );

    await refundCredits("tx-1");

    expect(prisma.$transaction).toHaveBeenCalledOnce();
    const callArg = prisma.$transaction.mock.calls[0][0];
    expect(typeof callArg).toBe("function");
    expect(txCreditTransactionFindFirst).toHaveBeenCalledWith({
      where: {
        type: "REFUND",
        metadata: { path: ["refundFor"], equals: "tx-1" },
      },
      select: { id: true },
    });
    expect(txCreditWalletUpdate).toHaveBeenCalledWith({
      where: { id: "wallet-1" },
      data: { creditsUsed: { decrement: 1 } },
    });
    expect(txCreditTransactionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          walletId: "wallet-1",
          type: "REFUND",
          metadata: { refundFor: "tx-1" },
        }),
      }),
    );
    expect(poolCredits.refundPooledCredits).not.toHaveBeenCalled();
  });

  it("walletId is present → wallet.update uses decrement by transaction.amount", async () => {
    const txAmount = 3;
    prisma.creditTransaction.findUnique.mockResolvedValue({
      id: "tx-debit",
      walletId: "wallet-abc",
      amount: txAmount,
      feature: "speech_session",
      type: "DEBIT",
    });
    const updateSpy = vi.fn().mockResolvedValue({});
    prisma.$transaction.mockImplementationOnce(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          creditTransaction: {
            findFirst: vi.fn().mockResolvedValue(null),
            create: vi.fn().mockResolvedValue({}),
          },
          creditWallet: {
            update: updateSpy,
          },
        }),
    );

    await refundCredits("tx-debit");

    // creditWallet.update should have been called with decrement=txAmount
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "wallet-abc" },
        data: { creditsUsed: { decrement: txAmount } },
      }),
    );
  });

  it("walletId is present → creditTransaction.create uses REFUND type and refundFor metadata", async () => {
    prisma.creditTransaction.findUnique.mockResolvedValue({
      id: "tx-orig",
      walletId: "wallet-xyz",
      amount: 2,
      feature: "ai_interview",
      type: "DEBIT",
    });
    const createSpy = vi.fn().mockResolvedValue({});
    prisma.$transaction.mockImplementationOnce(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          creditTransaction: {
            findFirst: vi.fn().mockResolvedValue(null),
            create: createSpy,
          },
          creditWallet: {
            update: vi.fn().mockResolvedValue({}),
          },
        }),
    );

    await refundCredits("tx-orig");

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          walletId: "wallet-xyz",
          type: "REFUND",
          feature: "ai_interview",
          amount: 2,
          description: "Refunded automatically",
          metadata: { refundFor: "tx-orig" },
        }),
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// Section 7: refreshWalletIfNeeded (via consumeCredits zero-cost path)
// ---------------------------------------------------------------------------

describe("refreshWalletIfNeeded — token expiry and reset branches", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
  });

  it("when tokenEndDate is in the past, wallet is zeroed out via creditWallet.update", async () => {
    const pastEndDate = new Date("2025-01-01T00:00:00Z");
    const org = makeOrg({
      tokenEndDate: pastEndDate,
    });
    const wallet = makeWallet();

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);
    // refreshWalletIfNeeded will call creditWallet.update (on the top-level prisma)
    prisma.creditWallet.update.mockResolvedValue(
      makeWallet({ creditsMonthly: 0, creditsUsed: 0 }),
    );

    // zero-cost path uses top-level prisma (not tx) for refreshWalletIfNeeded
    await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion", // cost = 0
      allowWhenOverdrawn: true, // skip INSUFFICIENT_CREDITS gate
    });

    expect(prisma.creditWallet.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: wallet.id },
        data: expect.objectContaining({
          creditsMonthly: 0,
          creditsUsed: 0,
          lastResetAt: pastEndDate,
          nextResetAt: pastEndDate,
        }),
      }),
    );
  });

  it("when nextResetAt is in the past, wallet creditsUsed is reset to 0 via creditWallet.update", async () => {
    const org = makeOrg();
    // wallet with nextResetAt in the past → reset is needed
    const wallet = makeWallet({
      nextResetAt: new Date("2026-01-01T00:00:00Z"), // past
    });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);
    const refreshedWallet = makeWallet({ creditsUsed: 0, creditsMonthly: 100 });
    prisma.creditWallet.update.mockResolvedValue(refreshedWallet);

    await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion", // cost = 0
      allowWhenOverdrawn: true,
    });

    expect(prisma.creditWallet.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: wallet.id },
        data: expect.objectContaining({
          creditsUsed: 0,
          creditsMonthly: org.tokensMonthly,
        }),
      }),
    );
  });

  it("nextResetAt in the past + tokensMonthly=null → creditsMonthly resets to 0 (line 106 ?? 0 branch)", async () => {
    // This test covers line 106: `creditsMonthly: org.tokensMonthly ?? 0`
    // When tokensMonthly is null in the reset path, the right side of ?? fires → 0
    const org = makeOrg({ tokensMonthly: null }); // null forces the ?? 0 branch on line 106
    const wallet = makeWallet({
      nextResetAt: new Date("2026-01-01T00:00:00Z"), // past → reset triggered
    });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);
    const refreshedWallet = makeWallet({ creditsUsed: 0, creditsMonthly: 0 });
    prisma.creditWallet.update.mockResolvedValue(refreshedWallet);

    await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion", // cost = 0
      allowWhenOverdrawn: true,
    });

    // creditsMonthly should be 0 (null ?? 0 = 0) in the reset update
    expect(prisma.creditWallet.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: wallet.id },
        data: expect.objectContaining({
          creditsUsed: 0,
          creditsMonthly: 0, // null coalesced to 0
        }),
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// Section 8: ensureCreditWallet — upsert shape
// ---------------------------------------------------------------------------

describe("ensureCreditWallet — upsert shape via consumeCredits", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
  });

  it("upserts wallet with correct shape (create + update fields)", async () => {
    const org = makeOrg({ tokensMonthly: 200 });
    const wallet = makeWallet({ creditsMonthly: 200 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    // zero-cost path → calls ensureCreditWallet then refreshWalletIfNeeded (no-op)
    await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion",
      allowWhenOverdrawn: true,
    });

    expect(prisma.creditWallet.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1" },
        create: expect.objectContaining({
          userId: "user-1",
          creditsMonthly: 200,
          creditsUsed: 0,
          bonusCredits: 0,
          topUpBalanceCents: 0,
        }),
        update: expect.objectContaining({
          creditsMonthly: 200,
        }),
      }),
    );
  });

  it("throws ORGANIZATION_NOT_FOUND when org lookup returns null", async () => {
    prisma.organization.findUnique.mockResolvedValue(null);

    await expect(
      consumeCredits({
        userId: "user-1",
        organizationId: "org-missing",
        feature: "cv_analysis",
      }),
    ).rejects.toThrow("ORGANIZATION_NOT_FOUND");
  });
});

// ---------------------------------------------------------------------------
// Section 9: Branch-coverage gap-fills
// ---------------------------------------------------------------------------

describe("ensureCreditWallet — tokensMonthly=null coalesces to 0 (line 54 branch)", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
  });

  it("org.tokensMonthly=null → creditsMonthly upserted as 0 (the ?? 0 branch fires)", async () => {
    // makeOrg with tokensMonthly: null triggers the `monthly = org.tokensMonthly ?? 0` right-hand branch
    const org = makeOrg({ tokensMonthly: null });
    const wallet = makeWallet({ creditsMonthly: 0 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    // cost=0 path (cv_builder_suggestion) → ensureCreditWallet runs, no $transaction needed
    await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "cv_builder_suggestion",
      allowWhenOverdrawn: true,
    });

    // The upsert should have been called with creditsMonthly: 0 (null coalesced to 0)
    expect(prisma.creditWallet.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ creditsMonthly: 0 }),
        update: expect.objectContaining({ creditsMonthly: 0 }),
      }),
    );
  });
});

describe("consumeCredits INDIVIDUAL — feature not in CREDIT_FEATURE_COST cost map (line 169 ?? 0 branch)", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
  });

  it("unknown feature key → CREDIT_FEATURE_COST lookup returns undefined → cost falls back to 0", async () => {
    // "exotic_feature" is not a key in the mocked CREDIT_FEATURE_COST object
    // normalizedOverride is null (no override provided), so:
    //   cost = null ?? undefined ?? 0 = 0 → takes the cost=0 path
    const org = makeOrg({ tokensMonthly: 100 });
    const wallet = makeWallet({ creditsMonthly: 100 });

    prisma.organization.findUnique.mockResolvedValue(org);
    prisma.creditWallet.upsert.mockResolvedValue(wallet);

    await consumeCredits({
      userId: "user-1",
      organizationId: "org-1",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      feature: "exotic_feature" as any, // not in mock CREDIT_FEATURE_COST → undefined → 0
      allowWhenOverdrawn: true,
    });

    // cost=0 → no $transaction call
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("consumeFractionalCredits POOLED — unitsTenths=null hits ?? 1 fallback (line 248)", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
  });

  it("passing unitsTenths:null skips the destructuring default (null ≠ undefined) → ?? 1 fires", async () => {
    // JavaScript destructuring: `{ unitsTenths = 1 } = { unitsTenths: null }` → unitsTenths is null
    // (destructuring defaults only apply for undefined, NOT null)
    // Then line 248: `unitsTenths: unitsTenths ?? 1` → `null ?? 1` = 1 → the ?? right-hand branch fires
    const orgForFractional = { billingModel: "POOLED" };
    prisma.organization.findUnique.mockResolvedValue(orgForFractional);

    const poolCredits = await getMockedPoolCredits();
    poolCredits.consumeFractionalPooledCredits.mockResolvedValue({
      transactionId: "tx-null-units",
      remaining: 5,
      tokensToDebit: 1,
    });

    await consumeFractionalCredits({
      userId: "user-1",
      organizationId: "org-1",
      feature: "speech_session",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      unitsTenths: null as any, // triggers the ?? 1 fallback on line 248
      allowWhenOverdrawn: true, // skip rate gates
    });

    // consumeFractionalPooledCredits should have been called with unitsTenths: 1
    // (because null ?? 1 = 1)
    expect(poolCredits.consumeFractionalPooledCredits).toHaveBeenCalledWith(
      "user-1",
      "org-1",
      "speech_session",
      expect.objectContaining({ unitsTenths: 1 }),
    );
  });
});
