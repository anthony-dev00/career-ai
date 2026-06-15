import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/rbac/require-permission", () => ({
  requireAdminPermission: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    curriculumTemplate: {
      findFirst: vi.fn(),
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

import { GET } from "@/app/api/admin/curriculum/templates/[id]/route";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";

const mockRequirePermission = requireAdminPermission as ReturnType<typeof vi.fn>;

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    curriculumTemplate: {
      findFirst: ReturnType<typeof vi.fn>;
    };
  };
}

describe("GET /api/admin/curriculum/templates/[id]", () => {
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

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: "tmpl_1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("returns 404 for unpublished or missing templates", async () => {
    const prisma = await getMockedPrisma();
    prisma.curriculumTemplate.findFirst.mockResolvedValue(null);

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: "tmpl_missing" }),
    });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Template not found");
    expect(prisma.curriculumTemplate.findFirst).toHaveBeenCalledWith({
      where: { id: "tmpl_missing", isPublished: true },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        modelType: true,
        totalWeeks: true,
        units: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            description: true,
            order: true,
            toolType: true,
            teksCode: true,
            teksDescription: true,
            _count: { select: { weeks: true } },
          },
        },
      },
    });
  });

  it("returns ordered template units with preview placeholders", async () => {
    const prisma = await getMockedPrisma();
    prisma.curriculumTemplate.findFirst.mockResolvedValue({
      id: "tmpl_1",
      name: "Published Template",
      slug: "published-template",
      description: "Visible template",
      modelType: "SIX_WEEK",
      totalWeeks: 6,
      units: [
        {
          id: "unit_1",
          name: "First Unit",
          description: "Build foundations",
          order: 1,
          toolType: "NONE",
          teksCode: "127.1",
          teksDescription: "Career Development",
          _count: { weeks: 2 },
        },
        {
          id: "unit_2",
          name: "Second Unit",
          description: null,
          order: 2,
          toolType: "WORK_SIMULATION",
          teksCode: null,
          teksDescription: null,
          _count: { weeks: 3 },
        },
        {
          id: "unit_3",
          name: "Third Unit",
          description: null,
          order: 3,
          toolType: "CV_ANALYSIS",
          teksCode: null,
          teksDescription: null,
          _count: { weeks: 1 },
        },
      ],
    });

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: "tmpl_1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(prisma.curriculumTemplate.findFirst).toHaveBeenCalledWith({
      where: { id: "tmpl_1", isPublished: true },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        modelType: true,
        totalWeeks: true,
        units: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            description: true,
            order: true,
            toolType: true,
            teksCode: true,
            teksDescription: true,
            _count: { select: { weeks: true } },
          },
        },
      },
    });
    expect(body.data).toEqual({
      id: "tmpl_1",
      name: "Published Template",
      slug: "published-template",
      description: "Visible template",
      modelType: "SIX_WEEK",
      totalWeeks: 6,
      units: [
        {
          id: "unit_1",
          name: "First Unit",
          description: "Build foundations",
          order: 1,
          toolType: "NONE",
          teksCode: "127.1",
          teksDescription: "Career Development",
          weekCount: 2,
          isUnlocked: true,
          completionPercent: 0,
        },
        {
          id: "unit_2",
          name: "Second Unit",
          description: null,
          order: 2,
          toolType: "WORK_SIMULATION",
          teksCode: null,
          teksDescription: null,
          weekCount: 3,
          isUnlocked: true,
          completionPercent: 0,
        },
        {
          id: "unit_3",
          name: "Third Unit",
          description: null,
          order: 3,
          toolType: "CV_ANALYSIS",
          teksCode: null,
          teksDescription: null,
          weekCount: 1,
          isUnlocked: true,
          completionPercent: 0,
        },
      ],
    });
  });
});
