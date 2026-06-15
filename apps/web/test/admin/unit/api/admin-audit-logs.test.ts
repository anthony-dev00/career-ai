import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — hoisted before handler imports
// ---------------------------------------------------------------------------

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  isOrgScoped: vi.fn(),
  canAccessOrganization: vi.fn(),
  PERMISSIONS: {
    AUDIT_VIEW: "audit.view",
  },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    adminAuditLog: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    // Admins live on the unified User table; admin invites on UserInvite —
    // the standalone Admin/AdminInvite Prisma models were removed.
    user: {
      findMany: vi.fn(),
    },
    userInvite: {
      findMany: vi.fn(),
    },
    organization: {
      findMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  return { prisma };
});

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const rawStatus = (err as { status?: number })?.status;
    const status = typeof rawStatus === "number" ? rawStatus : 500;
    const message = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status,
      headers: { "content-type": "application/json" },
    });
  }),
}));

// ---------------------------------------------------------------------------
// Handler import — after mocks
// ---------------------------------------------------------------------------

import { GET } from "@/app/api/admin/audit-logs/route";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

async function getMockedRbac() {
  const mod = await import("@/lib/admin/rbac");
  return {
    requireAdminPermission: mod.requireAdminPermission as ReturnType<typeof vi.fn>,
    isOrgScoped: mod.isOrgScoped as ReturnType<typeof vi.fn>,
    canAccessOrganization: mod.canAccessOrganization as ReturnType<typeof vi.fn>,
  };
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    adminAuditLog: {
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
    user: {
      findMany: ReturnType<typeof vi.fn>;
    };
    userInvite: {
      findMany: ReturnType<typeof vi.fn>;
    };
    organization: {
      findMany: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const OWNER_CONTEXT = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };
const AM_CONTEXT = {
  adminId: "admin-2",
  role: "ACCOUNT_MANAGER",
  assignedOrganizationIds: ["org-1", "org-2"],
};

const LOG_ENTRY = {
  id: "log-1",
  adminId: "admin-1",
  organizationId: "org-1",
  action: "admin_login",
  target: "admin-1",
  details: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
};

function makeRequest(params: Record<string, string> = {}): NextRequest {
  const url = new URL("http://localhost/api/admin/audit-logs");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return new NextRequest(url);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("GET /api/admin/audit-logs", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const { requireAdminPermission, isOrgScoped } = await getMockedRbac();
    requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    isOrgScoped.mockReturnValue(false);

    const prisma = await getMockedPrisma();
    prisma.$transaction.mockResolvedValue([[LOG_ENTRY], 1]);
    // entity-labels.ts now resolves admins through `prisma.user` (admins
    // are Users with role="admin") and admin invites through
    // `prisma.userInvite` (the unified invite table).
    prisma.user.findMany.mockResolvedValue([
      { id: "admin-1", name: "Admin One", email: "admin1@example.com" },
    ]);
    prisma.userInvite.findMany.mockResolvedValue([]);
    prisma.organization.findMany.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with paginated logs for OWNER", async () => {
    const response = await GET(makeRequest({ page: "1", pageSize: "10" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toHaveLength(1);
    expect(body.meta).toMatchObject({ page: 1, pageSize: 10, total: 1, totalPages: 1 });
    // enriched label fields present in response
    expect(body.data[0].adminLabel).toBe("Admin One <admin1@example.com>");
    expect(body.data[0].targetLabel).toBeNull(); // "admin_login" not in ACTION_ENTITY_MAP
  });

  it("uses defaults when page/pageSize omitted", async () => {
    const response = await GET(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.meta.page).toBe(1);
    expect(body.meta.pageSize).toBe(20);
  });

  it("returns 400 for invalid page param", async () => {
    const response = await GET(makeRequest({ page: "0" }));
    expect(response.status).toBe(400);
  });

  it("returns 400 for pageSize > 100", async () => {
    const response = await GET(makeRequest({ pageSize: "101" }));
    expect(response.status).toBe(400);
  });

  it("filters by adminId when provided", async () => {
    const prisma = await getMockedPrisma();

    await GET(makeRequest({ adminId: "admin-99" }));

    const whereArg = prisma.adminAuditLog.findMany.mock.calls[0][0].where;
    expect(whereArg.adminId).toBe("admin-99");
  });

  it("filters by action when provided", async () => {
    const prisma = await getMockedPrisma();

    await GET(makeRequest({ action: "admin_login" }));

    const whereArg = prisma.adminAuditLog.findMany.mock.calls[0][0].where;
    expect(whereArg.action).toBe("admin_login");
  });

  it("applies date range filter when startDate and endDate provided", async () => {
    const prisma = await getMockedPrisma();

    await GET(
      makeRequest({
        startDate: "2026-01-01T00:00:00.000Z",
        endDate: "2026-01-31T23:59:59.000Z",
      }),
    );

    const whereArg = prisma.adminAuditLog.findMany.mock.calls[0][0].where;
    expect(whereArg.createdAt).toBeDefined();
    expect(whereArg.createdAt.gte).toBeInstanceOf(Date);
    expect(whereArg.createdAt.lte).toBeInstanceOf(Date);
  });

  it("returns 400 for invalid datetime format", async () => {
    const response = await GET(makeRequest({ startDate: "not-a-date" }));
    expect(response.status).toBe(400);
  });

  it("returns 403 when CONTENT_MANAGER calls (no AUDIT_VIEW permission)", async () => {
    const { requireAdminPermission } = await getMockedRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );

    const response = await GET(makeRequest());
    expect(response.status).toBe(403);
  });

  it("returns 401 when unauthenticated", async () => {
    const { requireAdminPermission } = await getMockedRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("UNAUTHORIZED"), { status: 401 }),
    );

    const response = await GET(makeRequest());
    expect(response.status).toBe(401);
  });
});

describe("GET /api/admin/audit-logs — org-scoped roles (ACCOUNT_MANAGER/SUPPORT)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const { requireAdminPermission, isOrgScoped, canAccessOrganization } = await getMockedRbac();
    requireAdminPermission.mockResolvedValue(AM_CONTEXT);
    isOrgScoped.mockReturnValue(true);
    canAccessOrganization.mockImplementation(
      (_role: string, orgId: string, assignedIds: string[]) => assignedIds.includes(orgId),
    );

    const prisma = await getMockedPrisma();
    prisma.$transaction.mockResolvedValue([[LOG_ENTRY], 1]);
    // entity-labels.ts now resolves admins through `prisma.user` (admins
    // are Users with role="admin") and admin invites through
    // `prisma.userInvite` (the unified invite table).
    prisma.user.findMany.mockResolvedValue([
      { id: "admin-1", name: "Admin One", email: "admin1@example.com" },
    ]);
    prisma.userInvite.findMany.mockResolvedValue([]);
    prisma.organization.findMany.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("scopes query to assigned orgs only", async () => {
    const prisma = await getMockedPrisma();

    await GET(makeRequest());

    const whereArg = prisma.adminAuditLog.findMany.mock.calls[0][0].where;
    expect(whereArg.organizationId).toEqual({ in: ["org-1", "org-2"] });
  });

  it("scopes to specific org when it is in assigned orgs", async () => {
    const prisma = await getMockedPrisma();

    await GET(makeRequest({ organizationId: "org-1" }));

    const whereArg = prisma.adminAuditLog.findMany.mock.calls[0][0].where;
    expect(whereArg.organizationId).toEqual({ in: ["org-1"] });
  });

  it("returns 403 when org-scoped caller requests org outside their assignments", async () => {
    const response = await GET(makeRequest({ organizationId: "org-999" }));
    expect(response.status).toBe(403);
  });

  it("excludes admin-management logs (null organizationId) by virtue of org-scoped filter", async () => {
    const prisma = await getMockedPrisma();

    await GET(makeRequest());

    const whereArg = prisma.adminAuditLog.findMany.mock.calls[0][0].where;
    // The { in: [...] } filter naturally excludes null orgId rows
    expect(whereArg.organizationId).toHaveProperty("in");
    expect(whereArg.organizationId.in).not.toContain(null);
  });
});

describe("GET /api/admin/audit-logs — OWNER org filter", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const { requireAdminPermission, isOrgScoped } = await getMockedRbac();
    requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    isOrgScoped.mockReturnValue(false);

    const prisma = await getMockedPrisma();
    prisma.$transaction.mockResolvedValue([[LOG_ENTRY], 1]);
    // entity-labels.ts now resolves admins through `prisma.user` (admins
    // are Users with role="admin") and admin invites through
    // `prisma.userInvite` (the unified invite table).
    prisma.user.findMany.mockResolvedValue([
      { id: "admin-1", name: "Admin One", email: "admin1@example.com" },
    ]);
    prisma.userInvite.findMany.mockResolvedValue([]);
    prisma.organization.findMany.mockResolvedValue([]);
  });

  it("applies exact organizationId filter when OWNER passes one", async () => {
    const prisma = await getMockedPrisma();

    await GET(makeRequest({ organizationId: "org-42" }));

    const whereArg = prisma.adminAuditLog.findMany.mock.calls[0][0].where;
    expect(whereArg.organizationId).toBe("org-42");
  });

  it("returns all logs (no org filter) when OWNER passes no organizationId", async () => {
    const prisma = await getMockedPrisma();

    await GET(makeRequest());

    const whereArg = prisma.adminAuditLog.findMany.mock.calls[0][0].where;
    expect(whereArg.organizationId).toBeUndefined();
  });
});
