import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be defined before any imports that use them
// ---------------------------------------------------------------------------

vi.mock("@/lib/prisma", () => {
  const usageAlert = {
    findFirst: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn(),
  };
  const creditPool = { findUnique: vi.fn() };
  const organization = { findUnique: vi.fn() };
  const creditTransaction = { groupBy: vi.fn() };
  const organizationMember = { findUnique: vi.fn() };

  const prisma = {
    usageAlert,
    creditPool,
    organization,
    creditTransaction,
    organizationMember,
  };
  return { prisma };
});

vi.mock("@/lib/server/pool-credits", () => ({
  calculatePoolRemaining: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Helpers: import mocked modules after vi.mock hoisting
// ---------------------------------------------------------------------------

async function getMockedPrisma() {
  const { prisma } = await import("@/lib/prisma");
  return prisma as unknown as {
    usageAlert: {
      findFirst: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    creditPool: { findUnique: ReturnType<typeof vi.fn> };
    organization: { findUnique: ReturnType<typeof vi.fn> };
    creditTransaction: { groupBy: ReturnType<typeof vi.fn> };
    organizationMember: { findUnique: ReturnType<typeof vi.fn> };
  };
}

async function getMockedCalculatePoolRemaining() {
  const mod = await import("@/lib/server/pool-credits");
  return mod.calculatePoolRemaining as ReturnType<typeof vi.fn>;
}

// ---------------------------------------------------------------------------
// Import subject under test
// ---------------------------------------------------------------------------

import { generateAlerts } from "@/lib/server/usage-alerts";

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const ORG_ID = "org-test-1";

// ---------------------------------------------------------------------------
// generatePoolThresholdAlerts (tested via generateAlerts)
// ---------------------------------------------------------------------------

describe("generatePoolThresholdAlerts", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;
  let calculatePoolRemaining: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma = await getMockedPrisma();
    calculatePoolRemaining = await getMockedCalculatePoolRemaining();

    // Default stubs for the other three generators so they don't interfere
    prisma.organization.findUnique.mockResolvedValue(null);
    prisma.creditTransaction.groupBy.mockResolvedValue([]);
  });

  it("returns early without any DB alert calls when pool is not found", async () => {
    prisma.creditPool.findUnique.mockResolvedValue(null);

    await generateAlerts(ORG_ID);

    expect(prisma.usageAlert.create).not.toHaveBeenCalled();
    expect(prisma.usageAlert.updateMany).not.toHaveBeenCalled();
  });

  it("returns early without any DB alert calls when total credits is 0", async () => {
    const pool = { creditsTotal: 0, creditsUsed: 0, bonusCredits: 0 };
    prisma.creditPool.findUnique.mockResolvedValue(pool);
    calculatePoolRemaining.mockReturnValue(0);

    await generateAlerts(ORG_ID);

    expect(prisma.usageAlert.create).not.toHaveBeenCalled();
    expect(prisma.usageAlert.updateMany).not.toHaveBeenCalled();
  });

  it("resolves all 5 thresholds (updateMany x5) when pool usage is 0%", async () => {
    const pool = { creditsTotal: 100, creditsUsed: 0, bonusCredits: 0 };
    prisma.creditPool.findUnique.mockResolvedValue(pool);
    // remaining = 100, usedPercent = 0
    calculatePoolRemaining.mockReturnValue(100);
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    // usedPercent=0: none of the thresholds' trigger conditions are met
    // 0 >= 100-75=25? NO → resolve pool_75
    // 0 >= 100-50=50? NO → resolve pool_50
    // 0 >= 100-25=75? NO → resolve pool_25
    // 0 >= 100-10=90? NO → resolve pool_10
    // 0 >= 100-0=100? NO → resolve pool_0
    const poolThresholdCalls = prisma.usageAlert.updateMany.mock.calls.filter(
      (call) => call[0].where.alertType === "POOL_THRESHOLD",
    );
    expect(poolThresholdCalls).toHaveLength(5);

    const thresholdKeys = poolThresholdCalls.map(
      (call) => call[0].where.metadata.path[0] === "thresholdKey"
        ? call[0].where.metadata.equals
        : null,
    );
    expect(thresholdKeys).toContain("pool_75");
    expect(thresholdKeys).toContain("pool_50");
    expect(thresholdKeys).toContain("pool_25");
    expect(thresholdKeys).toContain("pool_10");
    expect(thresholdKeys).toContain("pool_0");

    expect(prisma.usageAlert.create).not.toHaveBeenCalled();
  });

  it("upserts pool_75 and resolves the other 4 thresholds when usage is 26%", async () => {
    // creditsTotal=100, creditsUsed=26, bonusCredits=0
    // remaining=74, total=100, usedPercent=Math.round((100-74)/100*100)=26
    // 26 >= 100-75=25 → YES → upsert pool_75
    // 26 >= 100-50=50 → NO  → resolve pool_50
    // 26 >= 100-25=75 → NO  → resolve pool_25
    // 26 >= 100-10=90 → NO  → resolve pool_10
    // 26 >= 100-0=100 → NO  → resolve pool_0
    const pool = { creditsTotal: 100, creditsUsed: 26, bonusCredits: 0 };
    prisma.creditPool.findUnique.mockResolvedValue(pool);
    calculatePoolRemaining.mockReturnValue(74);

    prisma.usageAlert.findFirst.mockResolvedValue(null); // no existing alert
    prisma.usageAlert.create.mockResolvedValue({});
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    // Should call create once for pool_75
    const createCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "POOL_THRESHOLD",
    );
    expect(createCalls).toHaveLength(1);
    expect(createCalls[0][0].data.metadata.thresholdKey).toBe("pool_75");

    // Should resolve the other 4
    const resolvedKeys = prisma.usageAlert.updateMany.mock.calls
      .filter((call) => call[0].where.alertType === "POOL_THRESHOLD")
      .map((call) => call[0].where.metadata.equals);
    expect(resolvedKeys).toContain("pool_50");
    expect(resolvedKeys).toContain("pool_25");
    expect(resolvedKeys).toContain("pool_10");
    expect(resolvedKeys).toContain("pool_0");
    expect(resolvedKeys).not.toContain("pool_75");
  });

  it("upserts all 5 thresholds when pool is fully exhausted (100% usage)", async () => {
    // remaining=0, total=100, usedPercent=100
    // 100 >= 25, 50, 75, 90, 100 → all fire
    const pool = { creditsTotal: 100, creditsUsed: 100, bonusCredits: 0 };
    prisma.creditPool.findUnique.mockResolvedValue(pool);
    calculatePoolRemaining.mockReturnValue(0);

    prisma.usageAlert.findFirst.mockResolvedValue(null);
    prisma.usageAlert.create.mockResolvedValue({});
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    const poolCreateCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "POOL_THRESHOLD",
    );
    expect(poolCreateCalls).toHaveLength(5);

    const createdKeys = poolCreateCalls.map(
      (call) => call[0].data.metadata.thresholdKey,
    );
    expect(createdKeys).toContain("pool_75");
    expect(createdKeys).toContain("pool_50");
    expect(createdKeys).toContain("pool_25");
    expect(createdKeys).toContain("pool_10");
    expect(createdKeys).toContain("pool_0");
  });

  it("uses title 'Credit pool exhausted' for the pool_0 threshold", async () => {
    const pool = { creditsTotal: 100, creditsUsed: 100, bonusCredits: 0 };
    prisma.creditPool.findUnique.mockResolvedValue(pool);
    calculatePoolRemaining.mockReturnValue(0);

    prisma.usageAlert.findFirst.mockResolvedValue(null);
    prisma.usageAlert.create.mockResolvedValue({});
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    const pool0Call = prisma.usageAlert.create.mock.calls.find(
      (call) =>
        call[0].data.alertType === "POOL_THRESHOLD" &&
        call[0].data.metadata.thresholdKey === "pool_0",
    );
    expect(pool0Call).toBeDefined();
    expect(pool0Call![0].data.title).toBe("Credit pool exhausted");
  });

  it("does not call create when an existing ACTIVE alert is found (deduplication)", async () => {
    const pool = { creditsTotal: 100, creditsUsed: 100, bonusCredits: 0 };
    prisma.creditPool.findUnique.mockResolvedValue(pool);
    calculatePoolRemaining.mockReturnValue(0);

    // Return an existing alert for every findFirst call
    prisma.usageAlert.findFirst.mockResolvedValue({ id: "existing-alert-1" });
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    // create must never be called since all alerts already exist
    const poolCreateCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "POOL_THRESHOLD",
    );
    expect(poolCreateCalls).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// generateBurnRateAlert (tested via generateAlerts)
// ---------------------------------------------------------------------------

describe("generateBurnRateAlert", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;
  let calculatePoolRemaining: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    prisma = await getMockedPrisma();
    calculatePoolRemaining = await getMockedCalculatePoolRemaining();

    // Default stubs for the other three generators so they don't interfere
    // pool thresholds: return null pool so it exits early
    // contract expiry: return null org so it exits early
    // user anomaly: return null org so it exits early
    // We will set creditPool and organization per-test
    prisma.creditTransaction.groupBy.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns without querying creditPool when org has no tokenEndDate", async () => {
    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: new Date("2026-01-01T00:00:00Z"),
      tokenEndDate: null,
    });
    prisma.creditPool.findUnique.mockResolvedValue(null);

    await generateAlerts(ORG_ID);

    // creditPool.findUnique should only be called from generatePoolThresholdAlerts
    // (which returns null pool → exits), NOT from generateBurnRateAlert
    // The key assertion: no BURN_RATE alerts were created or resolved
    expect(prisma.usageAlert.create).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ alertType: "BURN_RATE" }) }),
    );
    expect(prisma.usageAlert.updateMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ alertType: "BURN_RATE" }) }),
    );
  });

  it("returns without creating alerts when pool is not found (after org has tokenEndDate)", async () => {
    vi.setSystemTime(new Date("2026-03-19T00:00:00Z"));

    prisma.organization.findUnique.mockImplementation(async (args) => {
      // generateBurnRateAlert asks for tokenStartDate + tokenEndDate
      if (args?.select?.tokenStartDate !== undefined) {
        return {
          tokenStartDate: new Date("2026-01-01T00:00:00Z"),
          tokenEndDate: new Date("2026-12-31T00:00:00Z"),
        };
      }
      // generateContractExpiryAlerts / generateUserAnomalyAlerts
      return null;
    });
    prisma.creditPool.findUnique.mockResolvedValue(null);

    await generateAlerts(ORG_ID);

    expect(prisma.usageAlert.create).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ alertType: "BURN_RATE" }) }),
    );
  });

  it("calls resolveAlerts for BURN_RATE and does not upsert when avgDaily is 0", async () => {
    vi.setSystemTime(new Date("2026-03-19T00:00:00Z"));

    prisma.organization.findUnique.mockImplementation(async (args) => {
      if (args?.select?.tokenStartDate !== undefined && args?.select?.tokenEndDate !== undefined) {
        return {
          tokenStartDate: new Date("2026-01-01T00:00:00Z"),
          tokenEndDate: new Date("2026-12-31T00:00:00Z"),
        };
      }
      return null;
    });
    // pool has no consumption (creditsUsed=0, remaining = total)
    const pool = { creditsTotal: 1000, creditsUsed: 0, bonusCredits: 0 };
    prisma.creditPool.findUnique.mockResolvedValue(pool);
    // remaining = 1000, consumed = max(0, 1000-1000) = 0, avgDaily = 0
    calculatePoolRemaining.mockReturnValue(1000);
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    const burnRateResolveCalls = prisma.usageAlert.updateMany.mock.calls.filter(
      (call) => call[0].where.alertType === "BURN_RATE",
    );
    expect(burnRateResolveCalls).toHaveLength(1);
    // No thresholdKey filter when resolving (resolveAlerts called without thresholdKey)
    expect(burnRateResolveCalls[0][0].where.metadata).toBeUndefined();

    expect(prisma.usageAlert.create).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ alertType: "BURN_RATE" }) }),
    );
  });

  it("upserts BURN_RATE WARNING alert when pool will exhaust 31+ days before contract end", async () => {
    // Now = 2026-03-19, contract end = 2026-06-19 (91 days away)
    // Pool: total=1000, remaining=100, consumed=900
    // daysSinceStart: start=2026-01-01, now=2026-03-19 → ~77 days
    // avgDaily = 900/77 ≈ 11.69
    // daysUntilExhaustion = ceil(100/11.69) ≈ 9
    // daysUntilContractEnd = 91
    // 9 < 91 - 30 = 61 → TRUE → alert fires
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);

    prisma.organization.findUnique.mockImplementation(async (args) => {
      if (args?.select?.tokenStartDate !== undefined && args?.select?.tokenEndDate !== undefined) {
        return {
          tokenStartDate: new Date("2026-01-01T00:00:00Z"),
          tokenEndDate: new Date("2026-06-19T00:00:00Z"),
        };
      }
      return null;
    });

    const pool = { creditsTotal: 1000, creditsUsed: 900, bonusCredits: 0 };
    prisma.creditPool.findUnique.mockResolvedValue(pool);
    calculatePoolRemaining.mockReturnValue(100);

    prisma.usageAlert.findFirst.mockResolvedValue(null);
    prisma.usageAlert.create.mockResolvedValue({});
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    const burnRateCreateCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "BURN_RATE",
    );
    expect(burnRateCreateCalls).toHaveLength(1);
    expect(burnRateCreateCalls[0][0].data.severity).toBe("WARNING");
    expect(burnRateCreateCalls[0][0].data.title).toBe("High burn rate detected");
    expect(burnRateCreateCalls[0][0].data.metadata.thresholdKey).toBe("burn_rate_exceeds_contract");
  });

  it("calls resolveAlerts for BURN_RATE when pool will not exhaust early enough", async () => {
    // remaining=100, avgDaily=1, daysUntilExhaustion=100
    // contract end is 120 days away, 100 < 120-30=90 → FALSE → resolve
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);

    const contractEnd = new Date(now.getTime() + 120 * 86_400_000);
    // Start: 100 days ago so avgDaily = consumed/100
    const start = new Date(now.getTime() - 100 * 86_400_000);

    prisma.organization.findUnique.mockImplementation(async (args) => {
      if (args?.select?.tokenStartDate !== undefined && args?.select?.tokenEndDate !== undefined) {
        return {
          tokenStartDate: start,
          tokenEndDate: contractEnd,
        };
      }
      return null;
    });

    // remaining=100, consumed = 100 (100 total, 100 used), avgDaily=1, daysUntilExhaustion=100
    const pool = { creditsTotal: 200, creditsUsed: 100, bonusCredits: 0 };
    prisma.creditPool.findUnique.mockResolvedValue(pool);
    calculatePoolRemaining.mockReturnValue(100);

    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    const burnRateResolveCalls = prisma.usageAlert.updateMany.mock.calls.filter(
      (call) =>
        call[0].where.alertType === "BURN_RATE" &&
        call[0].where.metadata?.equals === "burn_rate_exceeds_contract",
    );
    expect(burnRateResolveCalls).toHaveLength(1);

    expect(prisma.usageAlert.create).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ alertType: "BURN_RATE" }) }),
    );
  });
});

// ---------------------------------------------------------------------------
// generateContractExpiryAlerts (tested via generateAlerts)
// ---------------------------------------------------------------------------

describe("generateContractExpiryAlerts", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;
  let calculatePoolRemaining: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    prisma = await getMockedPrisma();
    calculatePoolRemaining = await getMockedCalculatePoolRemaining();

    // Suppress pool threshold and burn rate generators
    prisma.creditPool.findUnique.mockResolvedValue(null);
    // Suppress user anomaly generator
    prisma.creditTransaction.groupBy.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns without any usageAlert calls when org has no tokenEndDate", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);

    // All org findUnique calls return null (no tokenEndDate)
    prisma.organization.findUnique.mockResolvedValue(null);

    await generateAlerts(ORG_ID);

    expect(prisma.usageAlert.create).not.toHaveBeenCalled();
    expect(prisma.usageAlert.updateMany).not.toHaveBeenCalled();
  });

  it("resolves all 3 thresholds without creating alerts when 31 days remain", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    // 31 days from now
    const contractEnd = new Date(now.getTime() + 31 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: new Date("2026-01-01T00:00:00Z"),
      tokenEndDate: contractEnd,
    });
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    // daysUntilEnd = ceil(31 * 86400000 / 86400000) = 31
    // 31 <= 30? NO for 30d threshold → daysUntilEnd > 30 → resolve 30d
    // 31 <= 7?  NO → resolve 7d
    // 31 <= 1?  NO → resolve 1d
    const contractExpiryCalls = prisma.usageAlert.updateMany.mock.calls.filter(
      (call) => call[0].where.alertType === "CONTRACT_EXPIRY",
    );
    expect(contractExpiryCalls).toHaveLength(3);

    const resolvedKeys = contractExpiryCalls.map((call) => call[0].where.metadata.equals);
    expect(resolvedKeys).toContain("contract_expiry_30d");
    expect(resolvedKeys).toContain("contract_expiry_7d");
    expect(resolvedKeys).toContain("contract_expiry_1d");

    expect(prisma.usageAlert.create).not.toHaveBeenCalled();
  });

  it("upserts 30d INFO alert and resolves 7d + 1d when 29 days remain", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    const contractEnd = new Date(now.getTime() + 29 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: new Date("2026-01-01T00:00:00Z"),
      tokenEndDate: contractEnd,
    });
    prisma.usageAlert.findFirst.mockResolvedValue(null);
    prisma.usageAlert.create.mockResolvedValue({});
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    // daysUntilEnd=29: 29<=30 AND 29>=0 → upsert 30d (INFO)
    // 29<=7? NO, 29>7 → resolve 7d
    // 29<=1? NO, 29>1 → resolve 1d
    const createCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "CONTRACT_EXPIRY",
    );
    expect(createCalls).toHaveLength(1);
    expect(createCalls[0][0].data.severity).toBe("INFO");
    expect(createCalls[0][0].data.metadata.thresholdKey).toBe("contract_expiry_30d");

    const resolvedKeys = prisma.usageAlert.updateMany.mock.calls
      .filter((call) => call[0].where.alertType === "CONTRACT_EXPIRY")
      .map((call) => call[0].where.metadata.equals);
    expect(resolvedKeys).toContain("contract_expiry_7d");
    expect(resolvedKeys).toContain("contract_expiry_1d");
    expect(resolvedKeys).not.toContain("contract_expiry_30d");
  });

  it("upserts 30d INFO and 7d WARNING, resolves 1d when 6 days remain", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    const contractEnd = new Date(now.getTime() + 6 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: new Date("2026-01-01T00:00:00Z"),
      tokenEndDate: contractEnd,
    });
    prisma.usageAlert.findFirst.mockResolvedValue(null);
    prisma.usageAlert.create.mockResolvedValue({});
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    const createCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "CONTRACT_EXPIRY",
    );
    expect(createCalls).toHaveLength(2);

    const createdKeys = createCalls.map((call) => call[0].data.metadata.thresholdKey);
    expect(createdKeys).toContain("contract_expiry_30d");
    expect(createdKeys).toContain("contract_expiry_7d");

    const create30 = createCalls.find(
      (call) => call[0].data.metadata.thresholdKey === "contract_expiry_30d",
    );
    const create7 = createCalls.find(
      (call) => call[0].data.metadata.thresholdKey === "contract_expiry_7d",
    );
    expect(create30![0].data.severity).toBe("INFO");
    expect(create7![0].data.severity).toBe("WARNING");

    const resolvedKeys = prisma.usageAlert.updateMany.mock.calls
      .filter((call) => call[0].where.alertType === "CONTRACT_EXPIRY")
      .map((call) => call[0].where.metadata.equals);
    expect(resolvedKeys).toContain("contract_expiry_1d");
    expect(resolvedKeys).not.toContain("contract_expiry_30d");
    expect(resolvedKeys).not.toContain("contract_expiry_7d");
  });

  it("upserts all 3 thresholds with CRITICAL for 1d when 0 days remain (contract expires today)", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    // Contract end = now → daysUntilEnd = ceil(0/86400000) = 0
    const contractEnd = new Date(now.getTime());

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: new Date("2026-01-01T00:00:00Z"),
      tokenEndDate: contractEnd,
    });
    prisma.usageAlert.findFirst.mockResolvedValue(null);
    prisma.usageAlert.create.mockResolvedValue({});
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    // daysUntilEnd=0: 0<=30 AND 0>=0 → upsert 30d
    //                 0<=7  AND 0>=0 → upsert 7d
    //                 0<=1  AND 0>=0 → upsert 1d
    const createCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "CONTRACT_EXPIRY",
    );
    expect(createCalls).toHaveLength(3);

    const create1 = createCalls.find(
      (call) => call[0].data.metadata.thresholdKey === "contract_expiry_1d",
    );
    expect(create1).toBeDefined();
    expect(create1![0].data.severity).toBe("CRITICAL");
    expect(create1![0].data.title).toBe("Contract expires today");
  });

  it("uses singular 'day' in title when 1 day remains", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    const contractEnd = new Date(now.getTime() + 1 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: new Date("2026-01-01T00:00:00Z"),
      tokenEndDate: contractEnd,
    });
    prisma.usageAlert.findFirst.mockResolvedValue(null);
    prisma.usageAlert.create.mockResolvedValue({});
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    // All 3 thresholds fire (daysUntilEnd=1: <=30, <=7, <=1)
    const createCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "CONTRACT_EXPIRY",
    );
    // Every created alert for daysUntilEnd=1 (non-zero) should say "1 day"
    const titlesWithOneDay = createCalls.filter(
      (call) => call[0].data.title === "Contract expires in 1 day",
    );
    expect(titlesWithOneDay.length).toBeGreaterThan(0);

    // None should say "1 days"
    const titlesWithPlural = createCalls.filter(
      (call) => call[0].data.title === "Contract expires in 1 days",
    );
    expect(titlesWithPlural).toHaveLength(0);
  });

  it("uses plural 'days' in title when 2 days remain", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    const contractEnd = new Date(now.getTime() + 2 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: new Date("2026-01-01T00:00:00Z"),
      tokenEndDate: contractEnd,
    });
    prisma.usageAlert.findFirst.mockResolvedValue(null);
    prisma.usageAlert.create.mockResolvedValue({});
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });

    await generateAlerts(ORG_ID);

    const createCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "CONTRACT_EXPIRY",
    );
    // All should say "2 days" (plural)
    const titlesWithTwoDays = createCalls.filter(
      (call) => call[0].data.title === "Contract expires in 2 days",
    );
    expect(titlesWithTwoDays.length).toBeGreaterThan(0);

    const titlesWithSingular = createCalls.filter(
      (call) => call[0].data.title === "Contract expires in 2 day",
    );
    expect(titlesWithSingular).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// generateUserAnomalyAlerts (tested via generateAlerts)
// ---------------------------------------------------------------------------

describe("generateUserAnomalyAlerts", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;
  let calculatePoolRemaining: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    prisma = await getMockedPrisma();
    calculatePoolRemaining = await getMockedCalculatePoolRemaining();

    // Suppress pool threshold + burn rate generators
    prisma.creditPool.findUnique.mockResolvedValue(null);
    // usageAlert mocks
    prisma.usageAlert.findFirst.mockResolvedValue(null);
    prisma.usageAlert.create.mockResolvedValue({});
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("skips groupBy entirely when org is less than 7 days old (warm-up period)", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    // Org started 5 days ago → daysSinceStart = ceil(5*86400000/86400000) = 5 < 7
    const start = new Date(now.getTime() - 5 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: start,
      tokenEndDate: new Date(now.getTime() + 365 * 86_400_000),
    });

    await generateAlerts(ORG_ID);

    expect(prisma.creditTransaction.groupBy).not.toHaveBeenCalled();
  });

  it("calls groupBy when org is exactly 7 days old (meets warm-up threshold)", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    // Org started exactly 7 days ago → daysSinceStart = 7 → NOT < 7 → proceeds
    const start = new Date(now.getTime() - 7 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: start,
      tokenEndDate: new Date(now.getTime() + 365 * 86_400_000),
    });
    prisma.creditTransaction.groupBy.mockResolvedValue([]);

    await generateAlerts(ORG_ID);

    expect(prisma.creditTransaction.groupBy).toHaveBeenCalledOnce();
  });

  it("returns without creating alerts when only 1 member has transactions", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    const start = new Date(now.getTime() - 30 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: start,
      tokenEndDate: new Date(now.getTime() + 365 * 86_400_000),
    });
    // Only 1 member — the implementation requires at least 2
    prisma.creditTransaction.groupBy.mockResolvedValue([
      { memberId: "member-1", _sum: { amount: 100 } },
    ]);

    await generateAlerts(ORG_ID);

    expect(prisma.usageAlert.create).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ alertType: "USER_ANOMALY" }) }),
    );
  });

  it("upserts USER_ANOMALY alert for a member consuming > 3x the average (4-member scenario)", async () => {
    // 4 members: A=100, B=1, C=1, D=1
    // avg = (100+1+1+1)/4 = 25.75
    // A (100) > 25.75 * 3 = 77.25 → YES → alert fires for A
    // B, C, D (1) > 77.25? NO → resolve for each
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    const start = new Date(now.getTime() - 30 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: start,
      tokenEndDate: new Date(now.getTime() + 365 * 86_400_000),
    });
    prisma.creditTransaction.groupBy.mockResolvedValue([
      { memberId: "member-a", _sum: { amount: 100 } },
      { memberId: "member-b", _sum: { amount: 1 } },
      { memberId: "member-c", _sum: { amount: 1 } },
      { memberId: "member-d", _sum: { amount: 1 } },
    ]);
    prisma.organizationMember.findUnique.mockResolvedValue({
      userId: "user-a",
      user: { name: "Alice", email: "alice@example.com" },
    });

    await generateAlerts(ORG_ID);

    const anomalyCreateCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "USER_ANOMALY",
    );
    expect(anomalyCreateCalls).toHaveLength(1);
    expect(anomalyCreateCalls[0][0].data.metadata.thresholdKey).toBe("user_anomaly_member-a");
    expect(anomalyCreateCalls[0][0].data.severity).toBe("WARNING");
  });

  it("sets userId on the USER_ANOMALY alert from the memberRecord", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    const start = new Date(now.getTime() - 30 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: start,
      tokenEndDate: new Date(now.getTime() + 365 * 86_400_000),
    });
    prisma.creditTransaction.groupBy.mockResolvedValue([
      { memberId: "member-a", _sum: { amount: 100 } },
      { memberId: "member-b", _sum: { amount: 1 } },
      { memberId: "member-c", _sum: { amount: 1 } },
      { memberId: "member-d", _sum: { amount: 1 } },
    ]);
    prisma.organizationMember.findUnique.mockResolvedValue({
      userId: "user-alice-id",
      user: { name: "Alice", email: "alice@example.com" },
    });

    await generateAlerts(ORG_ID);

    const anomalyCreateCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "USER_ANOMALY",
    );
    expect(anomalyCreateCalls).toHaveLength(1);
    expect(anomalyCreateCalls[0][0].data.userId).toBe("user-alice-id");
  });

  it("alert message includes credits count and ratio", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    const start = new Date(now.getTime() - 30 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: start,
      tokenEndDate: new Date(now.getTime() + 365 * 86_400_000),
    });
    // avg = (100+1+1+1)/4 = 25.75, ratio = round(100/25.75) = 4
    prisma.creditTransaction.groupBy.mockResolvedValue([
      { memberId: "member-a", _sum: { amount: 100 } },
      { memberId: "member-b", _sum: { amount: 1 } },
      { memberId: "member-c", _sum: { amount: 1 } },
      { memberId: "member-d", _sum: { amount: 1 } },
    ]);
    prisma.organizationMember.findUnique.mockResolvedValue({
      userId: "user-a",
      user: { name: "Alice", email: "alice@example.com" },
    });

    await generateAlerts(ORG_ID);

    const anomalyCreateCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "USER_ANOMALY",
    );
    expect(anomalyCreateCalls).toHaveLength(1);
    const message: string = anomalyCreateCalls[0][0].data.message;
    expect(message).toContain("100"); // consumed credits
    expect(message).toContain("credits");
    // ratio = Math.round(100/25.75) = 4
    expect(message).toMatch(/4x/);
  });

  it("calls resolveAlerts for non-anomalous members", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    const start = new Date(now.getTime() - 30 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: start,
      tokenEndDate: new Date(now.getTime() + 365 * 86_400_000),
    });
    prisma.creditTransaction.groupBy.mockResolvedValue([
      { memberId: "member-a", _sum: { amount: 100 } },
      { memberId: "member-b", _sum: { amount: 1 } },
      { memberId: "member-c", _sum: { amount: 1 } },
      { memberId: "member-d", _sum: { amount: 1 } },
    ]);
    prisma.organizationMember.findUnique.mockResolvedValue({
      userId: "user-a",
      user: { name: "Alice", email: "alice@example.com" },
    });

    await generateAlerts(ORG_ID);

    // B, C, D should be resolved (not anomalous)
    const resolvedAnomalyKeys = prisma.usageAlert.updateMany.mock.calls
      .filter((call) => call[0].where.alertType === "USER_ANOMALY")
      .map((call) => call[0].where.metadata.equals);
    expect(resolvedAnomalyKeys).toContain("user_anomaly_member-b");
    expect(resolvedAnomalyKeys).toContain("user_anomaly_member-c");
    expect(resolvedAnomalyKeys).toContain("user_anomaly_member-d");
    expect(resolvedAnomalyKeys).not.toContain("user_anomaly_member-a");
  });

  it("does not create a duplicate USER_ANOMALY alert when one already exists (deduplication)", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    const start = new Date(now.getTime() - 30 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: start,
      tokenEndDate: new Date(now.getTime() + 365 * 86_400_000),
    });
    prisma.creditTransaction.groupBy.mockResolvedValue([
      { memberId: "member-a", _sum: { amount: 100 } },
      { memberId: "member-b", _sum: { amount: 1 } },
      { memberId: "member-c", _sum: { amount: 1 } },
      { memberId: "member-d", _sum: { amount: 1 } },
    ]);
    prisma.organizationMember.findUnique.mockResolvedValue({
      userId: "user-a",
      user: { name: "Alice", email: "alice@example.com" },
    });

    // Existing ACTIVE alert already present for the anomalous member
    prisma.usageAlert.findFirst.mockResolvedValue({ id: "existing-anomaly-1" });

    await generateAlerts(ORG_ID);

    // create must NOT be called for USER_ANOMALY
    const anomalyCreateCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "USER_ANOMALY",
    );
    expect(anomalyCreateCalls).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// generateAlerts — orchestration
// ---------------------------------------------------------------------------

describe("generateAlerts", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;
  let calculatePoolRemaining: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    prisma = await getMockedPrisma();
    calculatePoolRemaining = await getMockedCalculatePoolRemaining();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("invokes all 4 sub-generators by triggering Prisma calls for each", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);

    // Set up org data visible to all four generators
    const orgWithDates = {
      tokenStartDate: new Date("2026-01-01T00:00:00Z"),
      tokenEndDate: new Date("2026-12-31T00:00:00Z"),
    };

    // organization.findUnique is called by:
    //   - generateBurnRateAlert (selects tokenStartDate + tokenEndDate)
    //   - generateContractExpiryAlerts (selects tokenEndDate)
    //   - generateUserAnomalyAlerts (selects tokenStartDate)
    prisma.organization.findUnique.mockResolvedValue(orgWithDates);

    // creditPool.findUnique is called by:
    //   - generatePoolThresholdAlerts
    //   - generateBurnRateAlert
    prisma.creditPool.findUnique.mockResolvedValue({
      creditsTotal: 100,
      creditsUsed: 0,
      bonusCredits: 0,
    });
    calculatePoolRemaining.mockReturnValue(100);

    // creditTransaction.groupBy is called by generateUserAnomalyAlerts
    // Return 1 member so it short-circuits (less than 2)
    prisma.creditTransaction.groupBy.mockResolvedValue([
      { memberId: "member-1", _sum: { amount: 10 } },
    ]);

    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });
    prisma.usageAlert.findFirst.mockResolvedValue(null);
    prisma.usageAlert.create.mockResolvedValue({});

    // Should not throw
    await expect(generateAlerts(ORG_ID)).resolves.toBeUndefined();

    // Verify pool threshold generator ran (creditPool.findUnique called)
    expect(prisma.creditPool.findUnique).toHaveBeenCalled();

    // Verify organization.findUnique was called (burn rate + contract expiry + user anomaly)
    expect(prisma.organization.findUnique).toHaveBeenCalled();

    // Verify user anomaly generator ran (groupBy called)
    expect(prisma.creditTransaction.groupBy).toHaveBeenCalledOnce();

    // Verify contract expiry + pool threshold generators ran (updateMany called)
    expect(prisma.usageAlert.updateMany).toHaveBeenCalled();
  });

  it("resolves successfully even when all sub-generators return early (all null)", async () => {
    prisma.organization.findUnique.mockResolvedValue(null);
    prisma.creditPool.findUnique.mockResolvedValue(null);
    prisma.creditTransaction.groupBy.mockResolvedValue([]);

    await expect(generateAlerts(ORG_ID)).resolves.toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// generateUserAnomalyAlerts — edge cases
// ---------------------------------------------------------------------------

describe("generateUserAnomalyAlerts — edge cases", () => {
  let prisma: Awaited<ReturnType<typeof getMockedPrisma>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    prisma = await getMockedPrisma();

    // Suppress pool threshold and burn rate generators
    prisma.creditPool.findUnique.mockResolvedValue(null);
    // Default usageAlert mocks
    prisma.usageAlert.findFirst.mockResolvedValue(null);
    prisma.usageAlert.create.mockResolvedValue({});
    prisma.usageAlert.updateMany.mockResolvedValue({ count: 0 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses 'Unknown' as display name when member has no user record (user is null)", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    // Org is 10 days old (past the 7-day warm-up period)
    const start = new Date(now.getTime() - 10 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: start,
      tokenEndDate: new Date(now.getTime() + 365 * 86_400_000),
    });

    // Two members: one normal (10 credits), one anomalous (100 credits)
    // avg = (10+100)/2 = 55, anomalous = 100 > 55*3 = 165? No.
    // Use a larger ratio: normal=1, anomalous=100 → avg=50.5, 100 > 151.5? No.
    // Use: normal=1, anomalous=200 → avg=100.5, 200 > 301.5? No.
    // Use: normal=1, anomalous=400 → avg=200.5, 400 > 601.5? No.
    // Need consumed > avg * 3. With 2 members: consumed > (consumed+other)/2 * 3
    // Let other=1, consumed=X: X > (X+1)/2 * 3 → 2X > 3X+3 → -X > 3 → impossible for positive X.
    // Must have >= 3 members total. Use 3: anomalous=100, normal1=1, normal2=1
    // avg=(100+1+1)/3=34, 100 > 34*3=102? No.
    // Use: anomalous=300, normal1=1, normal2=1 → avg=100.67, 300 > 302? No.
    // Use: anomalous=400, normal1=1, normal2=1 → avg=134, 400 > 402? No.
    // Use: anomalous=1000, normal1=1, normal2=1 → avg=334, 1000 > 1002? No.
    // The condition is strict: consumed > avgConsumption * 3
    // With 3 members: avg = (A+B+C)/3, A > (A+B+C)/3*3 = A+B+C → 0 > B+C, impossible.
    // With 4+ members it works. Use 4: anomalous=100, others=1 each
    // avg=(100+1+1+1)/4=25.75, 100 > 77.25 → YES.
    prisma.creditTransaction.groupBy.mockResolvedValue([
      { memberId: "member-anomalous", _sum: { amount: 100 } },
      { memberId: "member-b", _sum: { amount: 1 } },
      { memberId: "member-c", _sum: { amount: 1 } },
      { memberId: "member-d", _sum: { amount: 1 } },
    ]);

    // Anomalous member has NO user linked (user is null)
    prisma.organizationMember.findUnique.mockResolvedValue({
      userId: null,
      user: null,
    });

    await generateAlerts(ORG_ID);

    // Should have called create with "Unknown" in the title
    expect(prisma.usageAlert.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          title: expect.stringContaining("Unknown"),
        }),
      }),
    );
  });

  it("resolves alerts for all members when none are anomalous (both below 3x average)", async () => {
    const now = new Date("2026-03-19T00:00:00Z");
    vi.setSystemTime(now);
    const start = new Date(now.getTime() - 10 * 86_400_000);

    prisma.organization.findUnique.mockResolvedValue({
      tokenStartDate: start,
      tokenEndDate: new Date(now.getTime() + 365 * 86_400_000),
    });

    // Both members are close in consumption — neither exceeds 3x the average
    // avg=(10+12)/2=11, 10 < 33, 12 < 33 → both non-anomalous → resolveAlerts called for each
    prisma.creditTransaction.groupBy.mockResolvedValue([
      { memberId: "m1", _sum: { amount: 10 } },
      { memberId: "m2", _sum: { amount: 12 } },
    ]);

    await generateAlerts(ORG_ID);

    // resolveAlerts (updateMany) should be called for both members
    const anomalyResolveCalls = prisma.usageAlert.updateMany.mock.calls.filter(
      (call) => call[0].where.alertType === "USER_ANOMALY",
    );
    expect(anomalyResolveCalls.length).toBeGreaterThanOrEqual(2);

    // create should NOT have been called for USER_ANOMALY (no anomalies detected)
    const anomalyCreateCalls = prisma.usageAlert.create.mock.calls.filter(
      (call) => call[0].data.alertType === "USER_ANOMALY",
    );
    expect(anomalyCreateCalls).toHaveLength(0);
  });
});
