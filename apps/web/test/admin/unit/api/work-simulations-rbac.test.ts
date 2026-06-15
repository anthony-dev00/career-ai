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

vi.mock("@/lib/admin/work-simulations", () => ({
  getAdminWorkSimulationCatalog: vi.fn(),
  getAdminGenerationBatches: vi.fn(),
  createAdminGenerationBatch: vi.fn(),
  cancelAdminGenerationBatch: vi.fn(),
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

import { GET as getCatalog } from "@/app/api/admin/work-simulations/catalog/route";
import { GET as getGenerations, POST as postGenerations } from "@/app/api/admin/work-simulations/generations/route";
import { POST as cancelBatch } from "@/app/api/admin/work-simulations/generations/[batchId]/cancel/route";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";

const mockRequirePermission = requireAdminPermission as ReturnType<typeof vi.fn>;

function forbiddenError() {
  return Object.assign(new Error("FORBIDDEN"), { status: 403 });
}

function ownerContext() {
  return { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };
}

describe("work-simulations/catalog GET — SIMULATION_VIEW", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("calls requireAdminPermission with SIMULATION_VIEW", async () => {
    mockRequirePermission.mockResolvedValue(ownerContext());
    const { getAdminWorkSimulationCatalog } = await import("@/lib/admin/work-simulations");
    (getAdminWorkSimulationCatalog as ReturnType<typeof vi.fn>).mockResolvedValue({ items: [], total: 0 });

    const req = new NextRequest("http://localhost/api/admin/work-simulations/catalog");
    await getCatalog(req);
    expect(mockRequirePermission).toHaveBeenCalledWith(PERMISSIONS.SIMULATION_VIEW);
  });

  it("returns 403 when ACCOUNT_MANAGER lacks SIMULATION_VIEW", async () => {
    mockRequirePermission.mockRejectedValue(forbiddenError());
    const req = new NextRequest("http://localhost/api/admin/work-simulations/catalog");
    const res = await getCatalog(req);
    expect(res.status).toBe(403);
  });

  it("returns 403 when SUPPORT lacks SIMULATION_VIEW", async () => {
    mockRequirePermission.mockRejectedValue(forbiddenError());
    const req = new NextRequest("http://localhost/api/admin/work-simulations/catalog");
    const res = await getCatalog(req);
    expect(res.status).toBe(403);
  });
});

describe("work-simulations/generations GET — SIMULATION_VIEW", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("calls requireAdminPermission with SIMULATION_VIEW", async () => {
    mockRequirePermission.mockResolvedValue(ownerContext());
    const { getAdminGenerationBatches } = await import("@/lib/admin/work-simulations");
    (getAdminGenerationBatches as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    await getGenerations();
    expect(mockRequirePermission).toHaveBeenCalledWith(PERMISSIONS.SIMULATION_VIEW);
  });

  it("returns 403 for unauthorized role", async () => {
    mockRequirePermission.mockRejectedValue(forbiddenError());
    const res = await getGenerations();
    expect(res.status).toBe(403);
  });
});

describe("work-simulations/generations POST — SIMULATION_MANAGE", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("calls requireAdminPermission with SIMULATION_MANAGE", async () => {
    mockRequirePermission.mockResolvedValue(ownerContext());
    const { createAdminGenerationBatch } = await import("@/lib/admin/work-simulations");
    (createAdminGenerationBatch as ReturnType<typeof vi.fn>).mockResolvedValue("batch-1");

    const req = new NextRequest("http://localhost/api/admin/work-simulations/generations", {
      method: "POST",
      body: JSON.stringify({
        rows: [{ cluster: "Tech", role: "Engineer", taskCount: 3 }],
        applyVisibility: { visibilityMode: "ALL_ORGS" },
      }),
      headers: { "content-type": "application/json" },
    });
    await postGenerations(req);
    expect(mockRequirePermission).toHaveBeenCalledWith(PERMISSIONS.SIMULATION_MANAGE);
  });

  it("passes adminId from context to createAdminGenerationBatch", async () => {
    mockRequirePermission.mockResolvedValue(ownerContext());
    const { createAdminGenerationBatch } = await import("@/lib/admin/work-simulations");
    (createAdminGenerationBatch as ReturnType<typeof vi.fn>).mockResolvedValue("batch-1");

    const req = new NextRequest("http://localhost/api/admin/work-simulations/generations", {
      method: "POST",
      body: JSON.stringify({
        rows: [{ cluster: "Tech", role: "Engineer", taskCount: 3 }],
        applyVisibility: { visibilityMode: "ALL_ORGS" },
      }),
      headers: { "content-type": "application/json" },
    });
    await postGenerations(req);
    expect(createAdminGenerationBatch).toHaveBeenCalledWith(
      expect.objectContaining({ adminId: "admin-1" }),
    );
  });

  it("returns 403 for unauthorized role", async () => {
    mockRequirePermission.mockRejectedValue(forbiddenError());
    const req = new NextRequest("http://localhost/api/admin/work-simulations/generations", {
      method: "POST",
      body: JSON.stringify({
        rows: [{ cluster: "Tech", role: "Engineer" }],
        applyVisibility: { visibilityMode: "ALL_ORGS" },
      }),
      headers: { "content-type": "application/json" },
    });
    const res = await postGenerations(req);
    expect(res.status).toBe(403);
  });
});

describe("work-simulations/generations/[batchId]/cancel POST — SIMULATION_MANAGE", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("calls requireAdminPermission with SIMULATION_MANAGE", async () => {
    mockRequirePermission.mockResolvedValue(ownerContext());
    const { cancelAdminGenerationBatch } = await import("@/lib/admin/work-simulations");
    (cancelAdminGenerationBatch as ReturnType<typeof vi.fn>).mockResolvedValue({ cancelled: true });

    const req = new NextRequest("http://localhost/api/admin/work-simulations/generations/batch-1/cancel", {
      method: "POST",
    });
    await cancelBatch(req, { params: Promise.resolve({ batchId: "batch-1" }) });
    expect(mockRequirePermission).toHaveBeenCalledWith(PERMISSIONS.SIMULATION_MANAGE);
  });

  it("returns 403 for unauthorized role", async () => {
    mockRequirePermission.mockRejectedValue(forbiddenError());
    const req = new NextRequest("http://localhost/api/admin/work-simulations/generations/batch-1/cancel", {
      method: "POST",
    });
    const res = await cancelBatch(req, { params: Promise.resolve({ batchId: "batch-1" }) });
    expect(res.status).toBe(403);
  });
});
