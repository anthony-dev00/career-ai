import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/rbac/require-permission", () => ({
  requireAdminPermission: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    curriculumTemplate: {
      findMany: vi.fn(),
    },
  },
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

import { GET } from "@/app/api/admin/curriculum/templates/route";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";

const mockRequirePermission = requireAdminPermission as ReturnType<typeof vi.fn>;

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    curriculumTemplate: {
      findMany: ReturnType<typeof vi.fn>;
    };
  };
}

describe("GET /api/admin/curriculum/templates", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mockRequirePermission.mockResolvedValue({
      adminId: "admin-1",
      role: "OWNER",
      assignedOrganizationIds: [],
    });
  });

  it("returns 401 when unauthenticated", async () => {
    mockRequirePermission.mockRejectedValue(
      Object.assign(new Error("UNAUTHORIZED"), { status: 401 }),
    );

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("returns only published templates with computed unitCount", async () => {
    const prisma = await getMockedPrisma();
    prisma.curriculumTemplate.findMany.mockResolvedValue([
      {
        id: "tmpl_1",
        name: "Published Template",
        slug: "published-template",
        description: "Visible template",
        modelType: "SIX_WEEK",
        totalWeeks: 6,
        _count: { units: 4 },
      },
    ]);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(prisma.curriculumTemplate.findMany).toHaveBeenCalledWith({
      where: { isPublished: true },
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        modelType: true,
        totalWeeks: true,
        _count: { select: { units: true } },
      },
    });
    expect(body.data).toEqual([
      {
        id: "tmpl_1",
        name: "Published Template",
        slug: "published-template",
        description: "Visible template",
        modelType: "SIX_WEEK",
        totalWeeks: 6,
        unitCount: 4,
      },
    ]);
  });

  it("returns 500 on internal failures", async () => {
    const prisma = await getMockedPrisma();
    prisma.curriculumTemplate.findMany.mockRejectedValue(new Error("db down"));

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(typeof body.error).toBe("string");
  });
});
