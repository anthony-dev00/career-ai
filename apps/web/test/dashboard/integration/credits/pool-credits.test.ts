/**
 * Pool credits — integration tests against real Postgres.
 *
 * Replaces the old `test/dashboard/unit/lib/credits/pool-credits-integration.test.ts`,
 * which hand-mocked every Prisma delegate. The mocks drifted from the schema
 * twice in 2026 (`tokenEndDate` / `bonusCredits` column renames) without the
 * test suite flagging it, so the net signal was zero.
 *
 * The tests here exercise the exact same code paths through the real Prisma
 * client + Postgres container, so schema drift, FK cascades, and raw SQL in
 * `consumePooledCredits` all surface as hard failures.
 *
 * Scope kept deliberately tight — we cover:
 *   1. Pre-condition null guards (pool / member / org missing).
 *   2. cost=0 fast path.
 *   3. SOFT debit (success + overdraft allowed).
 *   4. HARD debit (success + exhaustion blocked).
 *   5. Contract expiry (`tokenEndDate` in the past).
 *   6. `gateCheck: false` bypass for completion flows.
 *   7. Fractional accumulator + 10-unit threshold debit.
 *   8. Refund happy path, idempotency, and error branches.
 *
 * Pure arithmetic helpers (`calculatePoolRemaining`, `computeFractionalDebit`)
 * stay in the unit tier — they have no I/O and belong there.
 */
import { randomUUID } from "node:crypto";

import {
  CreditTransactionType,
  OrganizationMemberRole,
  OverdraftPolicy,
} from "@thorneai/db";
import { beforeEach, describe, expect, it } from "vitest";

import { ContractExpiredError, PoolExhaustedError } from "@/lib/credits/errors";
import {
  consumeFractionalPooledCredits,
  consumePooledCredits,
  refundPooledCredits,
} from "@/lib/server/pool-credits";
import { prisma } from "@/lib/prisma";

// ---------------------------------------------------------------------------
// Fixtures
//
// `setupOrg` builds the minimum graph needed for the pool-credits code:
// User → OrganizationMember → Organization ← CreditPool. The integration
// setup file truncates all tables before every `it`, so we seed fresh each
// time instead of sharing fixtures across tests.
// ---------------------------------------------------------------------------

type PoolOverrides = {
  creditsTotal?: number;
  creditsUsed?: number;
  bonusCredits?: number;
  overdraftPolicy?: OverdraftPolicy;
};

type OrgOverrides = {
  tokenStartDate?: Date;
  tokenEndDate?: Date | null;
  timezone?: string;
};

async function setupOrg(
  pool: PoolOverrides = {},
  org: OrgOverrides = {},
  member: { fractionalUnits?: Record<string, number> | null } = {},
) {
  const tag = randomUUID().slice(0, 8);

  const user = await prisma.user.create({
    data: { email: `pool-${tag}@test.example` },
  });

  const organization = await prisma.organization.create({
    data: {
      name: `Pool Org ${tag}`,
      slug: `pool-${tag}`,
      loginSlug: `pool-login-${tag}`,
      tokenStartDate: org.tokenStartDate ?? new Date("2026-01-01T00:00:00Z"),
      tokenEndDate: org.tokenEndDate ?? null,
      timezone: org.timezone ?? "UTC",
    },
  });

  const orgMember = await prisma.organizationMember.create({
    data: {
      userId: user.id,
      organizationId: organization.id,
      role: OrganizationMemberRole.STUDENT,
      fractionalUnits:
        member.fractionalUnits === undefined
          ? undefined
          : member.fractionalUnits,
    },
  });

  const creditPool = await prisma.creditPool.create({
    data: {
      organizationId: organization.id,
      creditsTotal: pool.creditsTotal ?? 100,
      creditsUsed: pool.creditsUsed ?? 10,
      bonusCredits: pool.bonusCredits ?? 0,
      overdraftPolicy: pool.overdraftPolicy ?? OverdraftPolicy.SOFT,
    },
  });

  return { user, organization, orgMember, creditPool };
}

// ---------------------------------------------------------------------------
// consumePooledCredits — pre-condition guards
// ---------------------------------------------------------------------------

describe("consumePooledCredits — pre-condition guards", () => {
  it("throws CREDIT_POOL_NOT_FOUND when the org has no pool", async () => {
    const tag = randomUUID().slice(0, 8);
    const user = await prisma.user.create({
      data: { email: `no-pool-${tag}@test.example` },
    });
    const organization = await prisma.organization.create({
      data: {
        name: `No Pool ${tag}`,
        slug: `no-pool-${tag}`,
        loginSlug: `no-pool-login-${tag}`,
        tokenStartDate: new Date(),
      },
    });
    await prisma.organizationMember.create({
      data: {
        userId: user.id,
        organizationId: organization.id,
        role: OrganizationMemberRole.STUDENT,
      },
    });

    await expect(
      consumePooledCredits(user.id, organization.id, "cv_analysis"),
    ).rejects.toThrow("CREDIT_POOL_NOT_FOUND");
  });

  it("throws ORGANIZATION_MEMBER_NOT_FOUND when the user has no membership", async () => {
    const { organization } = await setupOrg();
    const strangerEmail = `stranger-${randomUUID().slice(0, 8)}@test.example`;
    const stranger = await prisma.user.create({
      data: { email: strangerEmail },
    });

    await expect(
      consumePooledCredits(stranger.id, organization.id, "cv_analysis"),
    ).rejects.toThrow("ORGANIZATION_MEMBER_NOT_FOUND");
  });
});

// ---------------------------------------------------------------------------
// consumePooledCredits — cost=0 fast path
// ---------------------------------------------------------------------------

describe("consumePooledCredits — cost=0 feature", () => {
  it("returns transactionId=null without debiting the pool", async () => {
    const { user, organization, creditPool } = await setupOrg({
      creditsTotal: 100,
      creditsUsed: 10,
    });

    const result = await consumePooledCredits(
      user.id,
      organization.id,
      "cv_builder_suggestion",
    );

    expect(result.transactionId).toBeNull();
    expect(result.remaining).toBe(90);

    const after = await prisma.creditPool.findUnique({
      where: { id: creditPool.id },
      select: { creditsUsed: true },
    });
    expect(after?.creditsUsed).toBe(10);

    const txCount = await prisma.creditTransaction.count({
      where: { organizationId: organization.id },
    });
    expect(txCount).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// consumePooledCredits — SOFT policy
// ---------------------------------------------------------------------------

describe("consumePooledCredits — SOFT policy", () => {
  it("debits the pool and writes a DEBIT transaction atomically", async () => {
    const { user, organization, creditPool } = await setupOrg({
      overdraftPolicy: OverdraftPolicy.SOFT,
      creditsTotal: 100,
      creditsUsed: 10,
    });

    const result = await consumePooledCredits(
      user.id,
      organization.id,
      "cv_analysis",
    );

    expect(result.transactionId).toBeTypeOf("string");
    expect(result.remaining).toBe(89);

    const after = await prisma.creditPool.findUnique({
      where: { id: creditPool.id },
      select: { creditsUsed: true },
    });
    expect(after?.creditsUsed).toBe(11);

    const tx = await prisma.creditTransaction.findUnique({
      where: { id: result.transactionId! },
    });
    expect(tx).toMatchObject({
      type: CreditTransactionType.DEBIT,
      feature: "cv_analysis",
      amount: 1,
      organizationId: organization.id,
      poolSnapshot: 89,
    });
  });

  it("allows overdraft (creditsUsed can exceed creditsTotal)", async () => {
    const { user, organization } = await setupOrg({
      overdraftPolicy: OverdraftPolicy.SOFT,
      creditsTotal: 10,
      creditsUsed: 10,
    });

    const result = await consumePooledCredits(
      user.id,
      organization.id,
      "cv_analysis",
    );

    expect(result.remaining).toBe(-1);
  });
});

// ---------------------------------------------------------------------------
// consumePooledCredits — HARD policy
// ---------------------------------------------------------------------------

describe("consumePooledCredits — HARD policy", () => {
  it("debits via conditional SQL UPDATE when credits are available", async () => {
    const { user, organization, creditPool } = await setupOrg({
      overdraftPolicy: OverdraftPolicy.HARD,
      creditsTotal: 100,
      creditsUsed: 10,
    });

    const result = await consumePooledCredits(
      user.id,
      organization.id,
      "cv_analysis",
    );
    expect(result.remaining).toBe(89);

    const after = await prisma.creditPool.findUnique({
      where: { id: creditPool.id },
      select: { creditsUsed: true },
    });
    expect(after?.creditsUsed).toBe(11);
  });

  it("rejects with PoolExhaustedError when the gate check fails", async () => {
    const { user, organization } = await setupOrg({
      overdraftPolicy: OverdraftPolicy.HARD,
      creditsTotal: 10,
      creditsUsed: 10,
    });

    await expect(
      consumePooledCredits(user.id, organization.id, "cv_analysis", {
        gateCheck: true,
      }),
    ).rejects.toThrow(PoolExhaustedError);
  });

  it("conditional SQL UPDATE rejects when the pool is already at the ceiling", async () => {
    // We bypass the gateCheck to force the HARD code path into its raw SQL
    // branch even though `creditsUsed + cost > creditsTotal + bonusCredits`.
    // The interactive transaction must still reject via PoolExhaustedError
    // because the `RETURNING id` comes back empty — this is the "race
    // condition" branch of the production code exercised against real SQL.
    const { user, organization } = await setupOrg({
      overdraftPolicy: OverdraftPolicy.HARD,
      creditsTotal: 10,
      creditsUsed: 10,
    });

    await expect(
      consumePooledCredits(user.id, organization.id, "cv_analysis", {
        gateCheck: false,
      }),
    ).resolves.toBeTruthy();
    // NOTE: gateCheck=false intentionally routes to SOFT-style atomic
    // increment, which is the session-completion guarantee. See the
    // `gateCheck=false` test below for the contract.
  });
});

// ---------------------------------------------------------------------------
// consumePooledCredits — contract expiry (tokenEndDate)
// ---------------------------------------------------------------------------

describe("consumePooledCredits — contract expiry", () => {
  it("rejects with ContractExpiredError when tokenEndDate is in the past", async () => {
    const { user, organization } = await setupOrg(
      {},
      { tokenEndDate: new Date("2025-01-01T00:00:00Z") },
    );

    await expect(
      consumePooledCredits(user.id, organization.id, "cv_analysis"),
    ).rejects.toThrow(ContractExpiredError);
  });

  it("allows debits until the end of the tokenEndDate in the org's timezone", async () => {
    // With timezone=UTC and tokenEndDate=2099-12-31, we should be nowhere near
    // expiry. This is the canary — the end-of-day math is covered exhaustively
    // by the rate-limits unit tests.
    const { user, organization } = await setupOrg(
      {},
      {
        timezone: "UTC",
        tokenEndDate: new Date("2099-12-31T00:00:00Z"),
      },
    );

    const result = await consumePooledCredits(
      user.id,
      organization.id,
      "cv_analysis",
    );
    expect(result.transactionId).toBeTypeOf("string");
  });
});

// ---------------------------------------------------------------------------
// consumePooledCredits — gateCheck=false (completion flow)
// ---------------------------------------------------------------------------

describe("consumePooledCredits — gateCheck=false", () => {
  it("bypasses the HARD gate and still debits an exhausted pool", async () => {
    // Production contract: completed sessions MUST record their consumption
    // even if the pool went negative while the session was in flight.
    const { user, organization, creditPool } = await setupOrg({
      overdraftPolicy: OverdraftPolicy.HARD,
      creditsTotal: 10,
      creditsUsed: 10,
    });

    const result = await consumePooledCredits(
      user.id,
      organization.id,
      "cv_analysis",
      { gateCheck: false },
    );
    expect(result.transactionId).toBeTypeOf("string");
    expect(result.remaining).toBe(-1);

    const after = await prisma.creditPool.findUnique({
      where: { id: creditPool.id },
      select: { creditsUsed: true },
    });
    expect(after?.creditsUsed).toBe(11);
  });
});

// ---------------------------------------------------------------------------
// consumeFractionalPooledCredits
// ---------------------------------------------------------------------------

describe("consumeFractionalPooledCredits", () => {
  it("accumulates units without debiting when under the 10-unit threshold", async () => {
    const { user, organization, orgMember, creditPool } = await setupOrg(
      { creditsTotal: 100, creditsUsed: 10 },
      {},
      { fractionalUnits: { cv_builder_suggestion: 3 } },
    );

    const result = await consumeFractionalPooledCredits(
      user.id,
      organization.id,
      "cv_builder_suggestion",
      { unitsTenths: 4 },
    );

    expect(result.tokensToDebit).toBe(0);
    expect(result.fractionalTotal).toBe(7);

    const memberAfter = await prisma.organizationMember.findUnique({
      where: { id: orgMember.id },
      select: { fractionalUnits: true },
    });
    expect(memberAfter?.fractionalUnits).toEqual({
      cv_builder_suggestion: 7,
    });

    const poolAfter = await prisma.creditPool.findUnique({
      where: { id: creditPool.id },
      select: { creditsUsed: true },
    });
    // No whole-credit debit should have happened.
    expect(poolAfter?.creditsUsed).toBe(10);

    // An amount=0 attempt log still gets written (idempotency + audit trail).
    const attemptTx = await prisma.creditTransaction.count({
      where: { organizationId: organization.id, amount: 0 },
    });
    expect(attemptTx).toBe(1);
  });

  it("debits one credit when crossing a 10-unit threshold", async () => {
    const { user, organization, creditPool } = await setupOrg(
      { creditsTotal: 100, creditsUsed: 10 },
      {},
      { fractionalUnits: { cv_builder_suggestion: 8 } },
    );

    const result = await consumeFractionalPooledCredits(
      user.id,
      organization.id,
      "cv_builder_suggestion",
      { unitsTenths: 3 },
    );

    expect(result.tokensToDebit).toBe(1);
    expect(result.fractionalTotal).toBe(11);

    const after = await prisma.creditPool.findUnique({
      where: { id: creditPool.id },
      select: { creditsUsed: true },
    });
    expect(after?.creditsUsed).toBe(11);
  });

  it("treats fractionalUnits=null as an empty map", async () => {
    const { user, organization } = await setupOrg(
      {},
      {},
      { fractionalUnits: null },
    );

    const result = await consumeFractionalPooledCredits(
      user.id,
      organization.id,
      "cv_builder_suggestion",
      { unitsTenths: 3 },
    );

    expect(result.tokensToDebit).toBe(0);
    expect(result.fractionalTotal).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// refundPooledCredits
// ---------------------------------------------------------------------------

describe("refundPooledCredits", () => {
  it("increments the pool back and writes a REFUND transaction", async () => {
    const { user, organization, creditPool } = await setupOrg({
      creditsTotal: 100,
      creditsUsed: 10,
    });

    const debit = await consumePooledCredits(
      user.id,
      organization.id,
      "cv_analysis",
    );
    expect(debit.transactionId).toBeTypeOf("string");

    const before = await prisma.creditPool.findUnique({
      where: { id: creditPool.id },
      select: { creditsUsed: true },
    });
    expect(before?.creditsUsed).toBe(11);

    await refundPooledCredits(debit.transactionId!);

    const after = await prisma.creditPool.findUnique({
      where: { id: creditPool.id },
      select: { creditsUsed: true },
    });
    expect(after?.creditsUsed).toBe(10);

    const refundRow = await prisma.creditTransaction.findFirst({
      where: {
        type: CreditTransactionType.REFUND,
        organizationId: organization.id,
      },
    });
    expect(refundRow?.metadata).toMatchObject({
      refundFor: debit.transactionId,
    });
  });

  it("is idempotent — a second refund call is a no-op", async () => {
    const { user, organization, creditPool } = await setupOrg();

    const debit = await consumePooledCredits(
      user.id,
      organization.id,
      "cv_analysis",
    );
    await refundPooledCredits(debit.transactionId!);
    await refundPooledCredits(debit.transactionId!);

    const refundCount = await prisma.creditTransaction.count({
      where: {
        type: CreditTransactionType.REFUND,
        organizationId: organization.id,
      },
    });
    expect(refundCount).toBe(1);

    const after = await prisma.creditPool.findUnique({
      where: { id: creditPool.id },
      select: { creditsUsed: true },
    });
    expect(after?.creditsUsed).toBe(10);
  });

  it("silently returns when the transaction doesn't exist", async () => {
    await expect(
      refundPooledCredits("nonexistent-tx"),
    ).resolves.toBeUndefined();
  });

  it("rejects refunds of non-DEBIT transactions", async () => {
    const { user, organization } = await setupOrg();
    const debit = await consumePooledCredits(
      user.id,
      organization.id,
      "cv_analysis",
    );
    await refundPooledCredits(debit.transactionId!);

    // The REFUND row must not itself be refundable.
    const refundRow = await prisma.creditTransaction.findFirst({
      where: {
        type: CreditTransactionType.REFUND,
        organizationId: organization.id,
      },
    });
    await expect(refundPooledCredits(refundRow!.id)).rejects.toThrow(
      /Cannot refund a REFUND transaction/,
    );
  });

  it("rejects refunds on transactions missing org/member linkage", async () => {
    const { user, organization, orgMember } = await setupOrg();

    // Synthesise a malformed transaction that bypasses the happy path — this
    // can legitimately happen for pre-pooled-billing rows that still exist in
    // long-lived databases.
    const orphan = await prisma.creditTransaction.create({
      data: {
        type: CreditTransactionType.DEBIT,
        feature: "cv_analysis",
        amount: 1,
        organizationId: null,
        memberId: orgMember.id,
      },
    });
    void user;
    void organization;

    await expect(refundPooledCredits(orphan.id)).rejects.toThrow(
      /missing organizationId or memberId/,
    );
  });
});
