import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  PERMISSIONS: {
    ADMIN_CHANGE_ROLE: "admin.change_role",
  },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    user: {
      findMany: vi.fn(),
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

import { GET } from "@/app/api/admin/admins/route";

async function getMockedRbac() {
  const mod = await import("@/lib/admin/rbac");
  return mod.requireAdminPermission as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    user: { findMany: ReturnType<typeof vi.fn> };
  };
}

const OWNER_CONTEXT = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };

// Admin rows are User rows; the API presents them as AdminRole (`role`) +
// AdminStatus (`status`) at the API boundary, but the underlying Prisma
// shape is `user.adminRole` + `user.status` (UserStatus).
const ADMIN_ROWS = [
  {
    id: "admin-1",
    name: "Alice Owner",
    email: "alice@example.com",
    adminRole: "OWNER",
    status: "ACTIVE",
    createdAt: new Date("2025-01-01"),
    _count: { organizationAssignments: 3 },
  },
  {
    id: "admin-2",
    name: "Bob Admin",
    email: "bob@example.com",
    adminRole: "ADMIN",
    status: "ACTIVE",
    createdAt: new Date("2025-02-01"),
    _count: { organizationAssignments: 1 },
  },
];

function makeRequest(): NextRequest {
  return new NextRequest("http://localhost/api/admin/admins");
}

describe("GET /api/admin/admins", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getMockedPrisma();
    prisma.user.findMany.mockResolvedValue(ADMIN_ROWS);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with list of admins", async () => {
    const response = await GET(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toHaveLength(2);
    expect(body.data[0]).toMatchObject({
      id: "admin-1",
      name: "Alice Owner",
      email: "alice@example.com",
      role: "OWNER",
      status: "ACTIVE",
      assignedOrgCount: 3,
    });
  });

  it("includes createdAt as ISO string", async () => {
    const response = await GET(makeRequest());
    const body = await response.json();

    expect(typeof body.data[0].createdAt).toBe("string");
    expect(body.data[0].createdAt).toBe("2025-01-01T00:00:00.000Z");
  });

  it("returns 403 when caller lacks ADMIN_CHANGE_ROLE permission", async () => {
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );

    const response = await GET(makeRequest());
    expect(response.status).toBe(403);
  });

  it("returns 401 when not authenticated", async () => {
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("UNAUTHORIZED"), { status: 401 }),
    );

    const response = await GET(makeRequest());
    expect(response.status).toBe(401);
  });
});
