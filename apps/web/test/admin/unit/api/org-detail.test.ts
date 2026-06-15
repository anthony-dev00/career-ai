import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler import
// ---------------------------------------------------------------------------

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  hasPermission: vi.fn(),
  PERMISSIONS: {
    ORG_VIEW: "org.view",
    ORG_EDIT: "org.edit",
    ORG_DELETE: "org.delete",
    POOL_SET_RATE_LIMITS: "pool.set_rate_limits",
  },
}));

vi.mock("@/lib/admin/organizations", () => ({
  getAdminOrganizationDetail: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    organization: { update: vi.fn(), delete: vi.fn() },
    creditPool: { deleteMany: vi.fn(), upsert: vi.fn() },
  };
  return { prisma };
});

vi.mock("@/lib/server/organizations", () => ({
  syncOrganizationWallet: vi.fn(),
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

import { GET, PATCH, DELETE } from "@/app/api/admin/organizations/[id]/route";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

async function getRbac() {
  const mod = await import("@/lib/admin/rbac");
  return {
    requireAdminPermission: mod.requireAdminPermission as ReturnType<typeof vi.fn>,
    hasPermission: mod.hasPermission as ReturnType<typeof vi.fn>,
  };
}

async function getOrgLib() {
  const mod = await import("@/lib/admin/organizations");
  return {
    getAdminOrganizationDetail: mod.getAdminOrganizationDetail as ReturnType<typeof vi.fn>,
  };
}

async function getPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    organization: { update: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };
    creditPool: { deleteMany: ReturnType<typeof vi.fn>; upsert: ReturnType<typeof vi.fn> };
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ORG_ID = "org-123";
const BASE_URL = `http://localhost/api/admin/organizations/${ORG_ID}`;
const DEFAULT_PARAMS = Promise.resolve({ id: ORG_ID });
const OWNER_CONTEXT = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };
const AM_CONTEXT = {
  adminId: "admin-2",
  role: "ACCOUNT_MANAGER",
  assignedOrganizationIds: [ORG_ID],
};
const ORG_DETAIL = { organization: { id: ORG_ID, name: "Acme" } };

function makePatchRequest(body: unknown) {
  return new Request(BASE_URL, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// GET /admin/organizations/[id]
// ---------------------------------------------------------------------------

describe("GET /admin/organizations/[id]", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const lib = await getOrgLib();
    lib.getAdminOrganizationDetail.mockResolvedValue(ORG_DETAIL);
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with ORG_VIEW and orgId", async () => {
    const rbac = await getRbac();
    await GET(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("org.view", ORG_ID);
  });

  it("returns 200 with org detail for OWNER", async () => {
    const res = await GET(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.organization.id).toBe(ORG_ID);
  });

  it("returns 403 when role lacks ORG_VIEW", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await GET(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 403 for CONTENT_MANAGER (no ORG_VIEW)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await GET(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 403 for ACCOUNT_MANAGER accessing unassigned org", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await GET(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 404 when org not found", async () => {
    const lib = await getOrgLib();
    lib.getAdminOrganizationDetail.mockResolvedValue(null);
    const res = await GET(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// PATCH /admin/organizations/[id]
// ---------------------------------------------------------------------------

describe("PATCH /admin/organizations/[id]", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    rbac.hasPermission.mockReturnValue(true);
    const lib = await getOrgLib();
    lib.getAdminOrganizationDetail.mockResolvedValue(ORG_DETAIL);
    const prisma = await getPrisma();
    prisma.organization.update.mockResolvedValue({});
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with ORG_EDIT and orgId", async () => {
    const rbac = await getRbac();
    await PATCH(makePatchRequest({ name: "New Name" }), { params: DEFAULT_PARAMS });
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("org.edit", ORG_ID);
  });

  it("returns 200 on valid patch for OWNER", async () => {
    const res = await PATCH(makePatchRequest({ name: "New Name" }), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(200);
  });

  it("returns 403 for CONTENT_MANAGER (no ORG_EDIT)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await PATCH(makePatchRequest({ name: "New Name" }), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 403 when ACCOUNT_MANAGER tries to set dailySessionLimits (no POOL_SET_RATE_LIMITS)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(AM_CONTEXT);
    rbac.hasPermission.mockReturnValue(false); // ACCOUNT_MANAGER lacks POOL_SET_RATE_LIMITS

    const res = await PATCH(
      makePatchRequest({ dailySessionLimits: { speech_session: 3 } }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(403);
  });

  it("returns 403 when ACCOUNT_MANAGER tries to set maxConcurrentSessions", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(AM_CONTEXT);
    rbac.hasPermission.mockReturnValue(false);

    const res = await PATCH(
      makePatchRequest({ maxConcurrentSessions: 5 }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(403);
  });

  it("allows OWNER to set rate limit fields", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    rbac.hasPermission.mockReturnValue(true);

    const res = await PATCH(
      makePatchRequest({ dailySessionLimits: { speech_session: 5 }, maxConcurrentSessions: 2 }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(200);
  });

  it("checks POOL_SET_RATE_LIMITS only when rate limit fields are present", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(AM_CONTEXT);
    rbac.hasPermission.mockReturnValue(false); // would block rate limits

    // Patch without rate limit fields — should succeed even without POOL_SET_RATE_LIMITS
    const res = await PATCH(
      makePatchRequest({ name: "New Name" }),
      { params: DEFAULT_PARAMS },
    );
    expect(res.status).toBe(200);
    // hasPermission for POOL_SET_RATE_LIMITS should NOT have been called
    expect(rbac.hasPermission).not.toHaveBeenCalled();
  });

  it("returns 400 on invalid payload", async () => {
    const res = await PATCH(makePatchRequest({ tokensMonthly: -1 }), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// DELETE /admin/organizations/[id]
// ---------------------------------------------------------------------------

describe("DELETE /admin/organizations/[id]", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getPrisma();
    prisma.organization.delete.mockResolvedValue({});
  });

  afterEach(() => vi.clearAllMocks());

  it("calls requireAdminPermission with ORG_DELETE and orgId", async () => {
    const rbac = await getRbac();
    await DELETE(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(rbac.requireAdminPermission).toHaveBeenCalledWith("org.delete", ORG_ID);
  });

  it("returns 200 on successful delete for OWNER", async () => {
    const res = await DELETE(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
  });

  it("returns 403 for ADMIN (no ORG_DELETE)", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await DELETE(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });

  it("returns 403 for ACCOUNT_MANAGER", async () => {
    const rbac = await getRbac();
    rbac.requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const res = await DELETE(new Request(BASE_URL), { params: DEFAULT_PARAMS });
    expect(res.status).toBe(403);
  });
});
