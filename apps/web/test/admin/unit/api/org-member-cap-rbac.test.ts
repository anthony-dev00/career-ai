import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler import
// ---------------------------------------------------------------------------

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
}));

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  PERMISSIONS: {
    POOL_VIEW: "pool.view",
    POOL_SET_CAP: "pool.set_cap",
  },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    organizationMember: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    adminAuditLog: { create: vi.fn() },
    organization: { findUnique: vi.fn() },
    creditTransaction: { findMany: vi.fn() },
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

import { PATCH as capPatch } from "@/app/api/admin/organizations/[id]/members/[memberId]/cap/route";
import { GET as usageGet } from "@/app/api/admin/organizations/[id]/members/usage/route";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ORG_ID = "org-123";
const MEMBER_ID = "member-1";
const CAP_URL = `http://localhost/api/admin/organizations/${ORG_ID}/members/${MEMBER_ID}/cap`;
const USAGE_URL = `http://localhost/api/admin/organizations/${ORG_ID}/members/usage`;
const CAP_PARAMS = Promise.resolve({ id: ORG_ID, memberId: MEMBER_ID });
const USAGE_PARAMS = Promise.resolve({ id: ORG_ID });
const OWNER_CONTEXT = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };

const EXISTING_MEMBER = {
  id: MEMBER_ID,
  organizationId: ORG_ID,
  suspended: false,
  dailySessionLimitsOverride: null,
  maxConcurrentSessionsOverride: null,
};

const MOCK_ORG_WITH_POOL = {
  billingModel: "POOLED",
  tokenStartDate: new Date("2026-01-01"),
  creditPool: {
    id: "pool-1",
    creditsTotal: 1000,
    creditsUsed: 0,
    bonusCredits: 0,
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
    organizationMember: {
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    adminAuditLog: { create: ReturnType<typeof vi.fn> };
    organization: { findUnique: ReturnType<typeof vi.fn> };
    creditTransaction: { findMany: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

// ---------------------------------------------------------------------------
// PATCH .../members/[memberId]/cap
// ---------------------------------------------------------------------------

describe("PATCH /admin/organizations/[id]/members/[memberId]/cap (RBAC)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getPrisma();
    prisma.organizationMember.findUnique.mockResolvedValue(EXISTING_MEMBER);
    prisma.organizationMember.update.mockResolvedValue({
      ...EXISTING_MEMBER,
      userId: "user-1",
      suspended: true,
    });
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with POOL_SET_CAP and orgId", async () => {
    const rbac = await getRbac();
    await capPatch(
      new Request(CAP_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ suspended: true }),
      }),
      { params: CAP_PARAMS },
    );
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("pool.set_cap", ORG_ID);
  });

  it("returns 200 for OWNER", async () => {
    const res = await capPatch(
      new Request(CAP_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ suspended: true }),
      }),
      { params: CAP_PARAMS },
    );
    expect(res.status).toBe(200);
  });

  it("returns 403 for SUPPORT (no POOL_SET_CAP)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await capPatch(
      new Request(CAP_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ suspended: true }),
      }),
      { params: CAP_PARAMS },
    );
    expect(res.status).toBe(403);
  });

  it("uses context.adminId in audit emit", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue({
      adminId: "admin-ctx-1",
      role: "OWNER",
      assignedOrganizationIds: [],
    });
    const auditMod = await import("@/lib/audit/log");
    const emitAuditEvent = auditMod.emitAuditEvent as ReturnType<typeof vi.fn>;

    await capPatch(
      new Request(CAP_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ suspended: true }),
      }),
      { params: CAP_PARAMS },
    );

    expect(emitAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: "admin-ctx-1" }),
    );
  });
});

// ---------------------------------------------------------------------------
// GET .../members/usage
// ---------------------------------------------------------------------------

describe("GET /admin/organizations/[id]/members/usage (RBAC)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getPrisma();
    prisma.organization.findUnique.mockResolvedValue(MOCK_ORG_WITH_POOL);
    prisma.organizationMember.findMany.mockResolvedValue([]);
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with POOL_VIEW and orgId", async () => {

    const rbac = await getRbac();
    await usageGet(new Request(USAGE_URL), { params: USAGE_PARAMS });
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("pool.view", ORG_ID);
  });

  it("returns 403 for CONTENT_MANAGER (no POOL_VIEW)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await usageGet(new Request(USAGE_URL), { params: USAGE_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 403 for ACCOUNT_MANAGER accessing unassigned org", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await usageGet(new Request(USAGE_URL), { params: USAGE_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 404 when org not found", async () => {
    const prisma = await getPrisma();
    prisma.organization.findUnique.mockResolvedValue(null);
    const res = await usageGet(new Request(USAGE_URL), { params: USAGE_PARAMS });
    expect(res.status).toBe(404);
  });
});
