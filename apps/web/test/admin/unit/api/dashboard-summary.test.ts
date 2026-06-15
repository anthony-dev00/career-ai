import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminContext: vi.fn(),
  isOrgScoped: vi.fn(),
}));

vi.mock("@/lib/admin/dashboard", () => ({
  getDashboardSummary: vi.fn(),
  getContentManagerDashboard: vi.fn(),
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

import { GET } from "@/app/api/admin/dashboard/summary/route";

async function getRbac() {
  const mod = await import("@/lib/admin/rbac");
  return {
    requireAdminContext: mod.requireAdminContext as ReturnType<typeof vi.fn>,
    isOrgScoped: mod.isOrgScoped as ReturnType<typeof vi.fn>,
  };
}

async function getDashboard() {
  const mod = await import("@/lib/admin/dashboard");
  return {
    getDashboardSummary: mod.getDashboardSummary as ReturnType<typeof vi.fn>,
    getContentManagerDashboard: mod.getContentManagerDashboard as ReturnType<typeof vi.fn>,
  };
}

const GLOBAL_STATS = {
  kpis: { organizations: 10, members: 100, pendingInvites: 5, activeGenerationBatches: 2 },
  curriculum: {
    kpis: { templates: 4, units: 32, lessons: 256 },
    recentTemplates: [],
  },
  recentOrganizations: [],
  recentInvites: [],
  generationBatches: [],
};

const SCOPED_STATS = {
  kpis: { organizations: 2, members: 20, pendingInvites: 1, activeGenerationBatches: 0 },
  curriculum: null,
  recentOrganizations: [],
  recentInvites: [],
  generationBatches: [],
};

const CONTENT_MANAGER_STATS = {
  kpis: { curriculumTemplates: 8, simulationTemplates: 12, activeGenerationBatches: 1 },
  generationBatches: [],
};

beforeEach(async () => {
  vi.clearAllMocks();
  const { isOrgScoped } = await getRbac();
  isOrgScoped.mockReturnValue(false);
});

afterEach(() => vi.clearAllMocks());

describe("GET /api/admin/dashboard/summary", () => {
  describe("OWNER — global dashboard", () => {
    it("calls getDashboardSummary with no filter", async () => {
      const { requireAdminContext } = await getRbac();
      const { getDashboardSummary } = await getDashboard();

      requireAdminContext.mockResolvedValue({ adminId: "a1", role: "OWNER", assignedOrganizationIds: [] });
      getDashboardSummary.mockResolvedValue(GLOBAL_STATS);

      const res = await GET();
      const body = await res.json();

      expect(getDashboardSummary).toHaveBeenCalledWith(undefined);
      expect(body).toEqual(GLOBAL_STATS);
      expect(res.status).toBe(200);
    });
  });

  describe("ADMIN — global dashboard", () => {
    it("calls getDashboardSummary with no filter", async () => {
      const { requireAdminContext } = await getRbac();
      const { getDashboardSummary } = await getDashboard();

      requireAdminContext.mockResolvedValue({ adminId: "a2", role: "ADMIN", assignedOrganizationIds: [] });
      getDashboardSummary.mockResolvedValue(GLOBAL_STATS);

      const res = await GET();

      expect(getDashboardSummary).toHaveBeenCalledWith(undefined);
      expect(res.status).toBe(200);
    });
  });

  describe("ACCOUNT_MANAGER — org-scoped dashboard", () => {
    it("calls getDashboardSummary filtered to assigned orgs", async () => {
      const { requireAdminContext, isOrgScoped } = await getRbac();
      const { getDashboardSummary } = await getDashboard();

      const assignedOrgs = ["org-1", "org-2"];
      requireAdminContext.mockResolvedValue({ adminId: "a3", role: "ACCOUNT_MANAGER", assignedOrganizationIds: assignedOrgs });
      isOrgScoped.mockReturnValue(true);
      getDashboardSummary.mockResolvedValue(SCOPED_STATS);

      const res = await GET();
      const body = await res.json();

      expect(getDashboardSummary).toHaveBeenCalledWith(assignedOrgs);
      expect(body).toEqual(SCOPED_STATS);
      expect(res.status).toBe(200);
    });
  });

  describe("SUPPORT — org-scoped dashboard", () => {
    it("calls getDashboardSummary filtered to assigned orgs", async () => {
      const { requireAdminContext, isOrgScoped } = await getRbac();
      const { getDashboardSummary } = await getDashboard();

      const assignedOrgs = ["org-3"];
      requireAdminContext.mockResolvedValue({ adminId: "a4", role: "SUPPORT", assignedOrganizationIds: assignedOrgs });
      isOrgScoped.mockReturnValue(true);
      getDashboardSummary.mockResolvedValue(SCOPED_STATS);

      const res = await GET();

      expect(getDashboardSummary).toHaveBeenCalledWith(assignedOrgs);
      expect(res.status).toBe(200);
    });
  });

  describe("CONTENT_MANAGER — curriculum/simulation stats only", () => {
    it("calls getContentManagerDashboard, not getDashboardSummary", async () => {
      const { requireAdminContext } = await getRbac();
      const { getDashboardSummary, getContentManagerDashboard } = await getDashboard();

      requireAdminContext.mockResolvedValue({ adminId: "a5", role: "CONTENT_MANAGER", assignedOrganizationIds: [] });
      getContentManagerDashboard.mockResolvedValue(CONTENT_MANAGER_STATS);

      const res = await GET();
      const body = await res.json();

      expect(getContentManagerDashboard).toHaveBeenCalledOnce();
      expect(getDashboardSummary).not.toHaveBeenCalled();
      expect(body).toEqual(CONTENT_MANAGER_STATS);
      expect(res.status).toBe(200);
    });
  });

  describe("auth failure", () => {
    it("returns 401 when requireAdminContext throws UNAUTHORIZED", async () => {
      const { requireAdminContext } = await getRbac();

      requireAdminContext.mockRejectedValue(Object.assign(new Error("UNAUTHORIZED"), { status: 401 }));

      const res = await GET();

      expect(res.status).toBe(401);
    });
  });
});
