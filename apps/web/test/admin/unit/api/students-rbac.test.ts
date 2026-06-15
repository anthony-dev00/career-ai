import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  isOrgScoped: vi.fn(),
  PERMISSIONS: { STUDENT_VIEW: "student.view" },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    user: { count: vi.fn(), findMany: vi.fn() },
    userInvite: { count: vi.fn(), findMany: vi.fn() },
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

import { GET } from "@/app/api/admin/students/route";

async function getRbac() {
  const mod = await import("@/lib/admin/rbac");
  return {
    requireAdminPermission: mod.requireAdminPermission as ReturnType<typeof vi.fn>,
    isOrgScoped: mod.isOrgScoped as ReturnType<typeof vi.fn>,
  };
}

async function getPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    user: { count: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn> };
    userInvite: { count: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

const OWNER_CTX = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };
const AM_CTX = { adminId: "admin-2", role: "ACCOUNT_MANAGER", assignedOrganizationIds: ["org-1"] };

function makeGetRequest(params: Record<string, string> = {}): NextRequest {
  const url = new URL("http://localhost/api/admin/students");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return new NextRequest(url.toString());
}

beforeEach(async () => {
  vi.clearAllMocks();
  const prisma = await getPrisma();
  prisma.$transaction.mockImplementation(async (ops: unknown[]) =>
    Promise.all(ops.map((op) => Promise.resolve(op))),
  );

  prisma.user.count.mockResolvedValue(0);
  prisma.user.findMany.mockResolvedValue([]);
  prisma.userInvite.count.mockResolvedValue(0);
  prisma.userInvite.findMany.mockResolvedValue([]);
});

afterEach(() => vi.clearAllMocks());

describe("GET /api/admin/students — RBAC", () => {
  it("returns 403 when requireAdminPermission throws 403", async () => {
    const { requireAdminPermission } = await getRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const response = await GET(makeGetRequest());
    expect(response.status).toBe(403);
  });

  it("returns 200 for OWNER with no org filter", async () => {
    const { requireAdminPermission, isOrgScoped } = await getRbac();
    requireAdminPermission.mockResolvedValue(OWNER_CTX);
    isOrgScoped.mockReturnValue(false);
    const response = await GET(makeGetRequest());
    expect(response.status).toBe(200);
  });

  it("forces org filter for ACCOUNT_MANAGER with no organizationId query param", async () => {
    const { requireAdminPermission, isOrgScoped } = await getRbac();
    requireAdminPermission.mockResolvedValue(AM_CTX);
    isOrgScoped.mockReturnValue(true);
    const prisma = await getPrisma();
    await GET(makeGetRequest());
    expect(prisma.user.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationMemberships: expect.objectContaining({
            some: expect.objectContaining({
              organizationId: { in: ["org-1"] },
            }),
          }),
        }),
      }),
    );
  });

  it("returns 403 for ACCOUNT_MANAGER requesting org not in assigned list", async () => {
    const { requireAdminPermission, isOrgScoped } = await getRbac();
    requireAdminPermission.mockResolvedValue(AM_CTX);
    isOrgScoped.mockReturnValue(true);
    const response = await GET(makeGetRequest({ organizationId: "org-99" }));
    expect(response.status).toBe(403);
  });

  it("passes requested organizationId for ACCOUNT_MANAGER when org is assigned", async () => {
    const { requireAdminPermission, isOrgScoped } = await getRbac();
    requireAdminPermission.mockResolvedValue(AM_CTX);
    isOrgScoped.mockReturnValue(true);
    const response = await GET(makeGetRequest({ organizationId: "org-1" }));
    expect(response.status).toBe(200);
  });
});
