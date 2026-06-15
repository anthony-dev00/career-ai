import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Shared RBAC mock
// ---------------------------------------------------------------------------

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  PERMISSIONS: {
    POOL_VIEW: "pool.view",
    POOL_CREATE: "pool.create",
    POOL_TOPUP: "pool.topup",
    POOL_SET_CAP: "pool.set_cap",
  },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    creditPool: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    organization: { findUnique: vi.fn() },
    creditTransaction: {
      create: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      aggregate: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  return { prisma };
});

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const e = err as { status?: number; message?: string };
    return new Response(JSON.stringify({ error: e.message ?? "Error" }), {
      status: e.status ?? 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

// ---------------------------------------------------------------------------
// Handler imports — after mocks
// ---------------------------------------------------------------------------

import { POST as adjustPost } from "@/app/api/admin/organizations/[id]/pool/adjust/route";
import { POST as topUpPost } from "@/app/api/admin/organizations/[id]/pool/top-up/route";
import { GET as analyticsGet } from "@/app/api/admin/organizations/[id]/pool/analytics/route";
import { GET as transactionsGet } from "@/app/api/admin/organizations/[id]/pool/transactions/route";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ORG_ID = "org-123";
const DEFAULT_PARAMS = Promise.resolve({ id: ORG_ID });
const OWNER_CONTEXT = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };

async function getRbac() {
  const mod = await import("@/lib/admin/rbac");
  return { requireAdminPermission: mod.requireAdminPermission as ReturnType<typeof vi.fn> };
}

async function getPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    creditPool: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
    organization: { findUnique: ReturnType<typeof vi.fn> };
    creditTransaction: {
      create: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      aggregate: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

function postRequest(url: string, body: unknown) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// POST .../pool/adjust
// ---------------------------------------------------------------------------

describe("POST /admin/organizations/[id]/pool/adjust", () => {
  const ADJUST_URL = `http://localhost/api/admin/organizations/${ORG_ID}/pool/adjust`;

  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getPrisma();
    prisma.creditPool.findUnique.mockResolvedValue({
      id: "pool-1", creditsUsed: 200, creditsTotal: 1000, bonusCredits: 0,
    });
    prisma.$transaction.mockImplementation(
      async (callback: (tx: {
        creditPool: {
          findUnique: typeof prisma.creditPool.findUnique;
          update: typeof prisma.creditPool.update;
        };
        creditTransaction: {
          create: typeof prisma.creditTransaction.create;
        };
      }) => Promise<unknown>) => {
        const tx = {
          creditPool: {
            findUnique: vi.fn().mockResolvedValue({
              id: "pool-1",
              creditsUsed: 200,
              creditsTotal: 1000,
              bonusCredits: 0,
            }),
            update: vi.fn().mockResolvedValue({ id: "pool-1", creditsUsed: 150 }),
          },
          creditTransaction: {
            create: vi.fn().mockResolvedValue({ id: "tx-1" }),
          },
        };
        return callback(tx);
      },
    );
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with POOL_CREATE and orgId", async () => {
    const rbac = await getRbac();
    await adjustPost(postRequest(ADJUST_URL, { amount: 100, description: "bonus" }), { params: DEFAULT_PARAMS });
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("pool.create", ORG_ID);
  });

  it("returns 200 on valid adjustment", async () => {
    const res = await adjustPost(
      postRequest(ADJUST_URL, { amount: 100, description: "bonus" }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(200);
  });

  it("returns 403 for SUPPORT (no POOL_CREATE)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await adjustPost(
      postRequest(ADJUST_URL, { amount: 100, description: "bonus" }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(403);
  });

  it("runs the pool update and credit transaction inside one interactive transaction", async () => {
    const prisma = await getPrisma();
    const txCreditPoolFindUnique = vi.fn().mockResolvedValue({
      id: "pool-1",
      creditsUsed: 200,
      creditsTotal: 1000,
      bonusCredits: 0,
    });
    const txCreditPoolUpdate = vi.fn().mockResolvedValue({
      id: "pool-1",
      creditsUsed: 150,
    });
    const txCreditTransactionCreate = vi.fn().mockResolvedValue({ id: "tx-1" });
    prisma.$transaction.mockImplementationOnce(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          creditPool: {
            findUnique: txCreditPoolFindUnique,
            update: txCreditPoolUpdate,
          },
          creditTransaction: {
            create: txCreditTransactionCreate,
          },
        }),
    );

    await adjustPost(
      postRequest(ADJUST_URL, { amount: 50, description: "test" }),
      { params: DEFAULT_PARAMS },
    );
    const txArg = prisma.$transaction.mock.calls[0][0];
    expect(typeof txArg).toBe("function");
    expect(txCreditPoolFindUnique).toHaveBeenCalledWith({
      where: { id: "pool-1" },
      select: { id: true, creditsUsed: true, creditsTotal: true, bonusCredits: true },
    });
    expect(txCreditPoolUpdate).toHaveBeenCalledWith({
      where: { id: "pool-1" },
      data: { creditsUsed: { decrement: 50 } },
    });
    expect(txCreditTransactionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: "ADJUST",
          amount: 50,
          organizationId: ORG_ID,
        }),
      }),
    );
  });

  it("returns 400 when payload is missing description", async () => {
    const res = await adjustPost(
      postRequest(ADJUST_URL, { amount: 100 }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(400);
  });

  it("returns 404 when pool not found", async () => {
    const prisma = await getPrisma();
    prisma.creditPool.findUnique.mockResolvedValue(null);
    const res = await adjustPost(
      postRequest(ADJUST_URL, { amount: 100, description: "bonus" }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// POST .../pool/top-up
// ---------------------------------------------------------------------------

describe("POST /admin/organizations/[id]/pool/top-up", () => {
  const TOPUP_URL = `http://localhost/api/admin/organizations/${ORG_ID}/pool/top-up`;

  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getPrisma();
    prisma.creditPool.findUnique.mockResolvedValue({ id: "pool-1" });
    prisma.$transaction.mockResolvedValue([{ id: "pool-1", bonusCredits: 200 }, { id: "tx-1" }]);
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with POOL_TOPUP and orgId", async () => {
    const rbac = await getRbac();
    await topUpPost(postRequest(TOPUP_URL, { amount: 100 }), { params: DEFAULT_PARAMS });
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("pool.topup", ORG_ID);
  });

  it("returns 200 on valid top-up", async () => {
    const res = await topUpPost(postRequest(TOPUP_URL, { amount: 100 }), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(200);
  });

  it("returns 403 for SUPPORT (no POOL_TOPUP)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await topUpPost(postRequest(TOPUP_URL, { amount: 100 }), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 400 when amount is zero or negative", async () => {
    const res = await topUpPost(postRequest(TOPUP_URL, { amount: 0 }), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(400);
  });

  it("returns 404 when pool not found", async () => {
    const prisma = await getPrisma();
    prisma.creditPool.findUnique.mockResolvedValue(null);
    const res = await topUpPost(postRequest(TOPUP_URL, { amount: 100 }), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// GET .../pool/analytics
// ---------------------------------------------------------------------------

describe("GET /admin/organizations/[id]/pool/analytics", () => {
  const ANALYTICS_URL = `http://localhost/api/admin/organizations/${ORG_ID}/pool/analytics`;

  const MOCK_ORG_WITH_POOL = {
    tokenStartDate: new Date("2026-01-01"),
    tokenEndDate: new Date("2026-12-31"),
    billingModel: "POOLED",
    creditPool: { creditsTotal: 1000, creditsUsed: 200, bonusCredits: 0 },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getPrisma();
    prisma.organization.findUnique.mockResolvedValue(MOCK_ORG_WITH_POOL);
    prisma.creditTransaction.findMany.mockResolvedValue([]);
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with POOL_VIEW and orgId", async () => {
    const rbac = await getRbac();
    await analyticsGet(new Request(ANALYTICS_URL), { params: DEFAULT_PARAMS });
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("pool.view", ORG_ID);
  });

  it("returns 200 with analytics data for OWNER", async () => {
    const res = await analyticsGet(new Request(ANALYTICS_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.dailySpend).toBeDefined();
    expect(body.featureDistribution).toBeDefined();
    expect(body.topUsers).toBeDefined();
  });

  it("returns 403 for CONTENT_MANAGER", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await analyticsGet(new Request(ANALYTICS_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 404 when org not found", async () => {
    const prisma = await getPrisma();
    prisma.organization.findUnique.mockResolvedValue(null);
    const res = await analyticsGet(new Request(ANALYTICS_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// GET .../pool/transactions
// ---------------------------------------------------------------------------

describe("GET /admin/organizations/[id]/pool/transactions", () => {
  const TX_URL = `http://localhost/api/admin/organizations/${ORG_ID}/pool/transactions`;

  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getPrisma();
    prisma.organization.findUnique.mockResolvedValue({ id: ORG_ID });
    prisma.$transaction.mockResolvedValue([0, []]);
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with POOL_VIEW and orgId", async () => {
    const rbac = await getRbac();
    await transactionsGet(new Request(TX_URL), { params: DEFAULT_PARAMS });
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("pool.view", ORG_ID);
  });

  it("returns 200 with transactions for SUPPORT", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue({
      adminId: "admin-3",
      role: "SUPPORT",
      assignedOrganizationIds: [ORG_ID],
    });
    const res = await transactionsGet(new Request(TX_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(200);
  });

  it("returns 403 for CONTENT_MANAGER", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await transactionsGet(new Request(TX_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 404 when org not found", async () => {
    const prisma = await getPrisma();
    prisma.organization.findUnique.mockResolvedValue(null);
    const res = await transactionsGet(new Request(TX_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(404);
  });
});
