import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/rbac/require-permission", () => ({
  requireAdminPermission: vi.fn(),
}));

vi.mock("@/lib/admin/rbac/constants", () => ({
  PERMISSIONS: {
    CURRICULUM_VIEW: "curriculum.view",
    CURRICULUM_MANAGE: "curriculum.manage",
    CURRICULUM_PUBLISH: "curriculum.publish",
    SIMULATION_VIEW: "simulation.view",
    SIMULATION_MANAGE: "simulation.manage",
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    curriculumTemplate: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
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

import { GET as getTemplates } from "@/app/api/admin/curriculum/templates/route";
import { GET as getTemplateById, PATCH as patchTemplate } from "@/app/api/admin/curriculum/templates/[id]/route";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";

const mockRequirePermission = requireAdminPermission as ReturnType<typeof vi.fn>;

function forbiddenError() {
  return Object.assign(new Error("FORBIDDEN"), { status: 403 });
}

function ownerContext() {
  return { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };
}

describe("curriculum/templates GET — CURRICULUM_VIEW", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("returns 200 when OWNER has CURRICULUM_VIEW", async () => {
    mockRequirePermission.mockResolvedValue(ownerContext());
    const { prisma } = await import("@/lib/prisma");
    (prisma.curriculumTemplate.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const res = await getTemplates();
    expect(res.status).toBe(200);
    expect(mockRequirePermission).toHaveBeenCalledWith(PERMISSIONS.CURRICULUM_VIEW);
  });

  it("returns 403 when ACCOUNT_MANAGER lacks CURRICULUM_VIEW", async () => {
    mockRequirePermission.mockRejectedValue(forbiddenError());
    const res = await getTemplates();
    expect(res.status).toBe(403);
  });

  it("returns 403 when SUPPORT lacks CURRICULUM_VIEW", async () => {
    mockRequirePermission.mockRejectedValue(forbiddenError());
    const res = await getTemplates();
    expect(res.status).toBe(403);
  });
});

describe("curriculum/templates/[id] GET — CURRICULUM_VIEW", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("returns 403 when permission denied", async () => {
    mockRequirePermission.mockRejectedValue(forbiddenError());
    const req = new NextRequest("http://localhost/api/admin/curriculum/templates/tmpl-1");
    const res = await getTemplateById(req, { params: Promise.resolve({ id: "tmpl-1" }) });
    expect(res.status).toBe(403);
  });

  it("calls requireAdminPermission with CURRICULUM_VIEW", async () => {
    mockRequirePermission.mockResolvedValue(ownerContext());
    const { prisma } = await import("@/lib/prisma");
    (prisma.curriculumTemplate.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    const req = new NextRequest("http://localhost/api/admin/curriculum/templates/tmpl-1");
    await getTemplateById(req, { params: Promise.resolve({ id: "tmpl-1" }) });
    expect(mockRequirePermission).toHaveBeenCalledWith(PERMISSIONS.CURRICULUM_VIEW);
  });
});

describe("curriculum/templates/[id] PATCH — CURRICULUM_PUBLISH", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("returns 403 for CONTENT_MANAGER on CURRICULUM_PUBLISH publish toggle", async () => {
    mockRequirePermission.mockRejectedValue(forbiddenError());
    const req = new NextRequest("http://localhost/api/admin/curriculum/templates/tmpl-1", {
      method: "PATCH",
      body: JSON.stringify({ isPublished: true }),
      headers: { "content-type": "application/json" },
    });
    const res = await patchTemplate(req, { params: Promise.resolve({ id: "tmpl-1" }) });
    expect(res.status).toBe(403);
  });

  it("calls requireAdminPermission with CURRICULUM_PUBLISH", async () => {
    mockRequirePermission.mockResolvedValue(ownerContext());
    const { prisma } = await import("@/lib/prisma");
    (prisma.curriculumTemplate.update as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "tmpl-1",
      slug: "test",
      isPublished: true,
    });

    const req = new NextRequest("http://localhost/api/admin/curriculum/templates/tmpl-1", {
      method: "PATCH",
      body: JSON.stringify({ isPublished: true }),
      headers: { "content-type": "application/json" },
    });
    await patchTemplate(req, { params: Promise.resolve({ id: "tmpl-1" }) });
    expect(mockRequirePermission).toHaveBeenCalledWith(PERMISSIONS.CURRICULUM_PUBLISH);
  });
});
