import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler import
// ---------------------------------------------------------------------------

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  PERMISSIONS: {
    POOL_VIEW: "pool.view",
    POOL_CREATE: "pool.create",
  },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    usageAlert: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  };
  return { prisma };
});

vi.mock("@/lib/server/usage-alerts", () => ({
  generateAlerts: vi.fn(),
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

import { GET, PATCH } from "@/app/api/admin/organizations/[id]/alerts/route";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ORG_ID = "org-123";
const ALERTS_URL = `http://localhost/api/admin/organizations/${ORG_ID}/alerts`;
const DEFAULT_PARAMS = Promise.resolve({ id: ORG_ID });
const OWNER_CONTEXT = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };
const MOCK_ALERT = {
  id: "alert-1",
  organizationId: ORG_ID,
  status: "ACTIVE",
};

async function getRbac() {
  const mod = await import("@/lib/admin/rbac");
  return { requireAdminPermission: mod.requireAdminPermission as ReturnType<typeof vi.fn> };
}

async function getPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    usageAlert: {
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
}

// ---------------------------------------------------------------------------
// GET /admin/organizations/[id]/alerts
// ---------------------------------------------------------------------------

describe("GET /admin/organizations/[id]/alerts", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getPrisma();
    prisma.usageAlert.findMany.mockResolvedValue([MOCK_ALERT]);
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with POOL_VIEW and orgId", async () => {
    const rbac = await getRbac();
    await GET(new Request(ALERTS_URL), { params: DEFAULT_PARAMS });
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("pool.view", ORG_ID);
  });

  it("returns 200 with alerts for OWNER", async () => {
    const res = await GET(new Request(ALERTS_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.alerts).toHaveLength(1);
  });

  it("returns 200 for SUPPORT (has POOL_VIEW, assigned org)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue({
      adminId: "admin-3",
      role: "SUPPORT",
      assignedOrganizationIds: [ORG_ID],
    });
    const res = await GET(new Request(ALERTS_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(200);
  });

  it("returns 403 for CONTENT_MANAGER (no POOL_VIEW)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await GET(new Request(ALERTS_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 403 for SUPPORT on unassigned org", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await GET(new Request(ALERTS_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
// PATCH /admin/organizations/[id]/alerts (dismiss)
// ---------------------------------------------------------------------------

describe("PATCH /admin/organizations/[id]/alerts", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getPrisma();
    prisma.usageAlert.findFirst.mockResolvedValue(MOCK_ALERT);
    prisma.usageAlert.update.mockResolvedValue({ ...MOCK_ALERT, status: "DISMISSED" });
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with POOL_CREATE and orgId", async () => {
    const rbac = await getRbac();
    await PATCH(
      new Request(ALERTS_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ alertId: "alert-1" }),
      }),
      { params: DEFAULT_PARAMS },
    );
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("pool.create", ORG_ID);
  });

  it("returns 200 and dismissed alert for OWNER", async () => {
    const res = await PATCH(
      new Request(ALERTS_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ alertId: "alert-1" }),
      }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.alert).toBeDefined();
  });

  it("uses context.adminId as dismissedBy", async () => {
    const prisma = await getPrisma();
    await PATCH(
      new Request(ALERTS_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ alertId: "alert-1" }),
      }),
      { params: DEFAULT_PARAMS },
    );
    expect(prisma.usageAlert.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ dismissedBy: "admin-1" }),
      }),
    );
  });

  it("returns 403 for CONTENT_MANAGER", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await PATCH(
      new Request(ALERTS_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ alertId: "alert-1" }),
      }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(403);
  });

  it("returns 404 when alert not found or already dismissed", async () => {
    const prisma = await getPrisma();
    prisma.usageAlert.findFirst.mockResolvedValue(null);
    const res = await PATCH(
      new Request(ALERTS_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ alertId: "nonexistent" }),
      }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(404);
  });

  it("returns 400 when alertId missing from payload", async () => {
    const res = await PATCH(
      new Request(ALERTS_URL, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(400);
  });
});
