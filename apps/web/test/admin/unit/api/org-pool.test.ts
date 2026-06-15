import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler import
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
    organization: { findUnique: vi.fn(), update: vi.fn() },
    creditPool: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    creditTransaction: { aggregate: vi.fn() },
  };
  return { prisma };
});

vi.mock("@/lib/server/pool-credits", () => ({
  calculatePoolRemaining: vi.fn(() => 500),
}));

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
// Handler import — after mocks
// ---------------------------------------------------------------------------

import { GET, PATCH } from "@/app/api/admin/organizations/[id]/pool/route";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ORG_ID = "org-123";
const BASE_URL = `http://localhost/api/admin/organizations/${ORG_ID}/pool`;
const DEFAULT_PARAMS = Promise.resolve({ id: ORG_ID });
const OWNER_CONTEXT = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };
const SUPPORT_CONTEXT = {
  adminId: "admin-3",
  role: "SUPPORT",
  assignedOrganizationIds: [ORG_ID],
};

const MOCK_ORG = {
  billingModel: "POOLED",
  tokenStartDate: new Date("2026-01-01"),
  tokenEndDate: new Date("2026-12-31"),
  creditPool: {
    id: "pool-1",
    creditsTotal: 1000,
    creditsUsed: 300,
    bonusCredits: 100,
    overdraftPolicy: "SOFT",
  },
};

async function getRbac() {
  const mod = await import("@/lib/admin/rbac");
  return { requireAdminPermission: mod.requireAdminPermission as ReturnType<typeof vi.fn> };
}

async function getPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    organization: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
    creditPool: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
    creditTransaction: { aggregate: ReturnType<typeof vi.fn> };
  };
}

// ---------------------------------------------------------------------------
// GET /admin/organizations/[id]/pool
// ---------------------------------------------------------------------------

describe("GET /admin/organizations/[id]/pool", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getPrisma();
    prisma.organization.findUnique.mockResolvedValue(MOCK_ORG);
    prisma.creditTransaction.aggregate.mockResolvedValue({ _sum: { amount: 0 } });
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with POOL_VIEW and orgId", async () => {
    const rbac = await getRbac();
    await GET(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("pool.view", ORG_ID);
  });

  it("returns 200 with pool data for OWNER", async () => {
    const res = await GET(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.pool).toBeDefined();
  });

  it("returns 200 for SUPPORT (has POOL_VIEW, assigned org)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(SUPPORT_CONTEXT);
    const res = await GET(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(200);
  });

  it("returns 403 for CONTENT_MANAGER (no POOL_VIEW)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await GET(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 403 for SUPPORT on unassigned org", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await GET(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 404 when org not found", async () => {
    const prisma = await getPrisma();
    prisma.organization.findUnique.mockResolvedValue(null);
    const res = await GET(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// PATCH /admin/organizations/[id]/pool
// ---------------------------------------------------------------------------

describe("PATCH /admin/organizations/[id]/pool", () => {
  const validPayload = { poolCreditsTotal: 2000 };

  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getPrisma();
    prisma.creditPool.findUnique.mockResolvedValue({ id: "pool-1", creditsTotal: 1000 });
    prisma.creditPool.update.mockResolvedValue({ id: "pool-1", creditsTotal: 2000 });
    prisma.organization.update.mockResolvedValue({});
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with POOL_CREATE and orgId", async () => {
    const rbac = await getRbac();
    await PATCH(
      new Request(BASE_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validPayload),
      }),
      { params: DEFAULT_PARAMS },
    );
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("pool.create", ORG_ID);
  });

  it("returns 200 on valid patch for OWNER", async () => {
    const res = await PATCH(
      new Request(BASE_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validPayload),
      }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(200);
  });

  it("returns 403 for SUPPORT (no POOL_CREATE)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await PATCH(
      new Request(BASE_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validPayload),
      }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(403);
  });

  it("returns 404 when no pool exists for org", async () => {
    const prisma = await getPrisma();
    prisma.creditPool.findUnique.mockResolvedValue(null);
    const res = await PATCH(
      new Request(BASE_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validPayload),
      }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(404);
  });

  it("returns 400 when no fields to update", async () => {
    const res = await PATCH(
      new Request(BASE_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(400);
  });
});
