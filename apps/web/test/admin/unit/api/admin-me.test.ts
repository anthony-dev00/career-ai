import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminContext: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  };
  return { prisma };
});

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

import { GET, PATCH } from "@/app/api/admin/me/route";

async function getMockedRbac() {
  const mod = await import("@/lib/admin/rbac");
  return mod.requireAdminContext as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
}

const ADMIN_CONTEXT = { adminId: "admin-1", role: "ADMIN", assignedOrganizationIds: ["org-1"] };

// Admin row is a User row with role="admin", adminRole set, status from
// UserStatus.
const ADMIN_RECORD = {
  id: "admin-1",
  name: "Alice",
  email: "alice@example.com",
  role: "admin",
  adminRole: "ADMIN",
  status: "ACTIVE",
  organizationAssignments: [{ organizationId: "org-1" }],
};

function makeGetRequest() {
  return new NextRequest("http://localhost/api/admin/me", { method: "GET" });
}

function makePatchRequest(body: unknown) {
  return new NextRequest("http://localhost/api/admin/me", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("GET /api/admin/me", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const requireAdminContext = await getMockedRbac();
    requireAdminContext.mockResolvedValue(ADMIN_CONTEXT);
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue(ADMIN_RECORD);
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with profile data", async () => {
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual({
      id: "admin-1",
      name: "Alice",
      email: "alice@example.com",
      role: "ADMIN",
      status: "ACTIVE",
      assignedOrganizationIds: ["org-1"],
    });
    expect(body.data.organizationAssignments).toBeUndefined();
  });

  it("maps organizationAssignments to assignedOrganizationIds", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue({
      ...ADMIN_RECORD,
      organizationAssignments: [{ organizationId: "org-2" }, { organizationId: "org-3" }],
    });
    const res = await GET(makeGetRequest());
    const body = await res.json();
    expect(body.data.assignedOrganizationIds).toEqual(["org-2", "org-3"]);
  });

  it("returns 401 when not authenticated", async () => {
    const requireAdminContext = await getMockedRbac();
    requireAdminContext.mockRejectedValue(
      Object.assign(new Error("UNAUTHORIZED"), { status: 401 }),
    );
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(401);
  });

  it("queries DB with correct select", async () => {
    const prisma = await getMockedPrisma();
    await GET(makeGetRequest());
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: "admin-1" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        adminRole: true,
        status: true,
        organizationAssignments: { select: { organizationId: true } },
      },
    });
  });

  it("returns 404 when admin record is not found", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue(null);
    const res = await GET(makeGetRequest());
    expect(res.status).toBe(404);
  });
});

describe("PATCH /api/admin/me", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const requireAdminContext = await getMockedRbac();
    requireAdminContext.mockResolvedValue(ADMIN_CONTEXT);
    const prisma = await getMockedPrisma();
    prisma.user.update.mockResolvedValue({ ...ADMIN_RECORD, name: "Updated Name" });
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with ok:true on valid update", async () => {
    const res = await PATCH(makePatchRequest({ name: "Updated Name" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.ok).toBe(true);
  });

  it("returns 400 for missing name", async () => {
    const res = await PATCH(makePatchRequest({}));
    expect(res.status).toBe(400);
  });

  it("returns 400 for empty name", async () => {
    const res = await PATCH(makePatchRequest({ name: "" }));
    expect(res.status).toBe(400);
  });

  it("returns 400 for malformed body", async () => {
    const req = new NextRequest("http://localhost/api/admin/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: "not-json",
    });
    const res = await PATCH(req);
    expect(res.status).toBe(400);
  });

  it("calls prisma.user.update with correct args", async () => {
    const prisma = await getMockedPrisma();
    await PATCH(makePatchRequest({ name: "Updated Name" }));
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "admin-1" },
      data: { name: "Updated Name" },
    });
  });

  it("returns 401 when not authenticated", async () => {
    const requireAdminContext = await getMockedRbac();
    requireAdminContext.mockRejectedValue(
      Object.assign(new Error("UNAUTHORIZED"), { status: 401 }),
    );
    const res = await PATCH(makePatchRequest({ name: "X" }));
    expect(res.status).toBe(401);
  });
});
