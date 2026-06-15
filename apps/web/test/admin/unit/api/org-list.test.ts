import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler import
// ---------------------------------------------------------------------------

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  isOrgScoped: vi.fn(),
  PERMISSIONS: {
    ORG_CREATE: "org.create",
    ORG_EDIT: "org.edit",
    ORG_VIEW: "org.view",
    ORG_DELETE: "org.delete",
    POOL_SET_RATE_LIMITS: "pool.set_rate_limits",
  },
}));

vi.mock("@/lib/admin/organizations", () => ({
  getAdminOrganizationsList: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    organization: { create: vi.fn() },
    creditPool: { create: vi.fn() },
  };
  return { prisma };
});

vi.mock("@/lib/server/organizations", () => ({
  generateOrganizationSlug: vi.fn((name: string) => name.toLowerCase().replace(/\s+/g, "-")),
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

import { GET, POST } from "@/app/api/admin/organizations/route";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

async function getRbac() {
  const mod = await import("@/lib/admin/rbac");
  return {
    requireAdminPermission: mod.requireAdminPermission as ReturnType<typeof vi.fn>,
    isOrgScoped: mod.isOrgScoped as ReturnType<typeof vi.fn>,
  };
}

async function getOrgLib() {
  const mod = await import("@/lib/admin/organizations");
  return {
    getAdminOrganizationsList: mod.getAdminOrganizationsList as ReturnType<typeof vi.fn>,
  };
}

async function getPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    organization: { create: ReturnType<typeof vi.fn> };
    creditPool: { create: ReturnType<typeof vi.fn> };
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const BASE_URL = "http://localhost/api/admin/organizations";

const OWNER_CONTEXT = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };
const ACCOUNT_MANAGER_CONTEXT = {
  adminId: "admin-2",
  role: "ACCOUNT_MANAGER",
  assignedOrganizationIds: ["org-1", "org-2"],
};

const LIST_RESPONSE = {
  organizations: [],
  meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  filters: { sortBy: "createdAt", sortDir: "desc" },
};

// ---------------------------------------------------------------------------
// GET /admin/organizations
// ---------------------------------------------------------------------------

describe("GET /admin/organizations", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    rbac.isOrgScoped.mockReturnValue(false);
    const lib = await getOrgLib();
    lib.getAdminOrganizationsList.mockResolvedValue(LIST_RESPONSE);
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 for admin with ORG_VIEW permission", async () => {
    const res = await GET(new Request(BASE_URL));
    expect(res.status).toBe(200);
  });

  it("calls requireAdminPermission with ORG_VIEW", async () => {
    const rbac = await getRbac();
    await GET(new Request(BASE_URL));
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("org.view");
  });

  it("passes no orgFilter for non-scoped roles (OWNER)", async () => {
    const lib = await getOrgLib();
    await GET(new Request(BASE_URL));
    const callArg = lib.getAdminOrganizationsList.mock.calls[0][0];
    expect(callArg.orgFilter).toBeUndefined();
  });

  it("passes orgFilter with assigned org IDs for ACCOUNT_MANAGER", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(ACCOUNT_MANAGER_CONTEXT);
    rbac.isOrgScoped.mockReturnValue(true);

    const lib = await getOrgLib();
    await GET(new Request(BASE_URL));

    const callArg = lib.getAdminOrganizationsList.mock.calls[0][0];
    expect(callArg.orgFilter).toEqual({ id: { in: ["org-1", "org-2"] } });
  });

  it("passes orgFilter with empty array for org-scoped admin with no assignments", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue({
      adminId: "admin-3",
      role: "SUPPORT",
      assignedOrganizationIds: [],
    });
    rbac.isOrgScoped.mockReturnValue(true);

    const lib = await getOrgLib();
    await GET(new Request(BASE_URL));

    const callArg = lib.getAdminOrganizationsList.mock.calls[0][0];
    expect(callArg.orgFilter).toEqual({ id: { in: [] } });
  });

  it("forwards search/page query params", async () => {
    const lib = await getOrgLib();
    await GET(new Request(`${BASE_URL}?search=acme&page=2&pageSize=10`));
    const callArg = lib.getAdminOrganizationsList.mock.calls[0][0];
    expect(callArg.search).toBe("acme");
    expect(callArg.page).toBe(2);
    expect(callArg.pageSize).toBe(10);
  });

  it("returns 400 for invalid query params", async () => {
    const res = await GET(new Request(`${BASE_URL}?page=not-a-number`));
    expect(res.status).toBe(400);
  });

  it("propagates auth errors (e.g. 403 FORBIDDEN for CONTENT_MANAGER)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await GET(new Request(BASE_URL));
    expect(res.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
// POST /admin/organizations
// ---------------------------------------------------------------------------

describe("POST /admin/organizations", () => {
  const validPayload = {
    name: "Acme Corp",
    tokensMonthly: 1000,
    tokenStartDate: "2026-01-01T00:00:00.000Z",
    tokenEndDate: "2026-12-31T00:00:00.000Z",
    billingModel: "POOLED",
    poolCreditsTotal: 500,
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getPrisma();
    prisma.organization.create.mockResolvedValue({ id: "org-new", ...validPayload });
    prisma.creditPool.create.mockResolvedValue({ id: "pool-new" });
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with ORG_CREATE", async () => {
    const rbac = await getRbac();
    await POST(
      new Request(BASE_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validPayload),
      }),
    );
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("org.create");
  });

  it("returns 403 when CONTENT_MANAGER lacks ORG_CREATE", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await POST(
      new Request(BASE_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validPayload),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("returns 201/200 with created org for OWNER", async () => {
    const res = await POST(
      new Request(BASE_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validPayload),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.organization).toBeDefined();
  });

  it("uses context.adminId as createdByUserId", async () => {
    const prisma = await getPrisma();
    await POST(
      new Request(BASE_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validPayload),
      }),
    );
    expect(prisma.organization.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ createdByUserId: "admin-1" }),
      }),
    );
  });

  it("returns 400 when payload is invalid", async () => {
    const res = await POST(
      new Request(BASE_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "" }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 when POOLED billing but no tokenEndDate", async () => {
    const { tokenEndDate: _, ...noEndDate } = validPayload;
    const res = await POST(
      new Request(BASE_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...noEndDate, billingModel: "POOLED" }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("creates CreditPool when billingModel is POOLED", async () => {
    const prisma = await getPrisma();
    await POST(
      new Request(BASE_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validPayload),
      }),
    );
    expect(prisma.creditPool.create).toHaveBeenCalledOnce();
  });

  it("does not create CreditPool when billingModel is INDIVIDUAL", async () => {
    const prisma = await getPrisma();
    await POST(
      new Request(BASE_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...validPayload, billingModel: "INDIVIDUAL", tokenEndDate: undefined }),
      }),
    );
    expect(prisma.creditPool.create).not.toHaveBeenCalled();
  });
});
