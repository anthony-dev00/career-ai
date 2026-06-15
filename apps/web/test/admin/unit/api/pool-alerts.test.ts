import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler import
// ---------------------------------------------------------------------------

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  PERMISSIONS: { POOL_VIEW: "pool.view", POOL_CREATE: "pool.create" },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    usageAlert: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  };
  return { prisma };
});

vi.mock("@/lib/server/usage-alerts", () => ({
  generateAlerts: vi.fn(),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const message = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

// ---------------------------------------------------------------------------
// Handler imports — after mocks
// ---------------------------------------------------------------------------

import { GET, PATCH } from "@/app/api/admin/organizations/[id]/alerts/route";

// ---------------------------------------------------------------------------
// Typed accessors for mocked modules
// ---------------------------------------------------------------------------

async function getMockedAuth() {
  const mod = await import("@/lib/admin/rbac");
  return mod.requireAdminPermission as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    usageAlert: {
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
}

async function getMockedGenerateAlerts() {
  const mod = await import("@/lib/server/usage-alerts");
  return mod.generateAlerts as ReturnType<typeof vi.fn>;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const BASE_URL = "http://localhost/api/admin/organizations/org-1/alerts";
const DEFAULT_PARAMS = Promise.resolve({ id: "org-1" });
const DEFAULT_CONTEXT = { adminId: "admin-123", role: "OWNER", assignedOrganizationIds: [] };

function makeGetRequest(url = BASE_URL): Request {
  return new Request(url, { method: "GET" });
}

function makePatchRequest(body: unknown, url = BASE_URL): Request {
  return new Request(url, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// GET /admin/organizations/[id]/alerts
// ---------------------------------------------------------------------------

describe("GET /admin/organizations/[id]/alerts", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const requireAdminPermission = await getMockedAuth();
    requireAdminPermission.mockResolvedValue(DEFAULT_CONTEXT);
    const generateAlerts = await getMockedGenerateAlerts();
    generateAlerts.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns { alerts: [...] } with status 200 on happy path", async () => {
    const prisma = await getMockedPrisma();
    prisma.usageAlert.findMany.mockResolvedValue([{ id: "a1", status: "ACTIVE" }]);

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.alerts).toBeDefined();
    expect(body.alerts).toHaveLength(1);
    expect(body.alerts[0].id).toBe("a1");
  });

  it("calls findMany with status filter when ?status=ACTIVE is in URL", async () => {
    const prisma = await getMockedPrisma();
    prisma.usageAlert.findMany.mockResolvedValue([]);

    await GET(
      makeGetRequest(`${BASE_URL}?status=ACTIVE`),
      { params: DEFAULT_PARAMS },
    );

    expect(prisma.usageAlert.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: "ACTIVE" }),
      }),
    );
  });

  it("calls findMany without status in where clause when no filter is provided", async () => {
    const prisma = await getMockedPrisma();
    prisma.usageAlert.findMany.mockResolvedValue([]);

    await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    const callArgs = prisma.usageAlert.findMany.mock.calls[0][0];
    expect(callArgs.where).not.toHaveProperty("status");
  });

  it("calls generateAlerts before findMany (order is preserved)", async () => {
    const prisma = await getMockedPrisma();
    const generateAlerts = await getMockedGenerateAlerts();
    const callOrder: string[] = [];

    generateAlerts.mockImplementation(async () => {
      callOrder.push("generateAlerts");
    });
    prisma.usageAlert.findMany.mockImplementation(async () => {
      callOrder.push("findMany");
      return [];
    });

    await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    expect(callOrder[0]).toBe("generateAlerts");
    expect(callOrder[1]).toBe("findMany");
  });

  it("returns error response when requireAdmin throws (not authenticated)", async () => {
    const requireAdmin = await getMockedAuth();
    requireAdmin.mockRejectedValue(new Error("Unauthorized"));
    const prisma = await getMockedPrisma();
    prisma.usageAlert.findMany.mockResolvedValue([]);

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(500);
  });
});

// ---------------------------------------------------------------------------
// PATCH /admin/organizations/[id]/alerts
// ---------------------------------------------------------------------------

describe("PATCH /admin/organizations/[id]/alerts", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const requireAdminPermission = await getMockedAuth();
    requireAdminPermission.mockResolvedValue(DEFAULT_CONTEXT);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns { alert: { ... } } with status 200 when dismissing a valid active alert", async () => {
    const prisma = await getMockedPrisma();
    const existingAlert = { id: "alert-1", organizationId: "org-1", status: "ACTIVE" };
    const updatedAlert = { id: "alert-1", status: "DISMISSED", dismissedBy: "admin-123" };

    prisma.usageAlert.findFirst.mockResolvedValue(existingAlert);
    prisma.usageAlert.update.mockResolvedValue(updatedAlert);

    const response = await PATCH(
      makePatchRequest({ alertId: "alert-1" }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.alert).toBeDefined();
    expect(body.alert.id).toBe("alert-1");
    expect(body.alert.status).toBe("DISMISSED");
  });

  it("returns 400 with { error: 'Invalid payload' } when alertId is missing", async () => {
    const response = await PATCH(
      makePatchRequest({}),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid payload");
  });

  it("returns 400 with { error: 'Invalid payload' } when alertId is an empty string", async () => {
    const response = await PATCH(
      makePatchRequest({ alertId: "" }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid payload");
  });

  it("returns 404 with correct error when alert is not found", async () => {
    const prisma = await getMockedPrisma();
    prisma.usageAlert.findFirst.mockResolvedValue(null);

    const response = await PATCH(
      makePatchRequest({ alertId: "nonexistent-alert" }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Alert not found or already dismissed");
  });

  it("calls findFirst with organizationId filter matching the route param", async () => {
    const prisma = await getMockedPrisma();
    prisma.usageAlert.findFirst.mockResolvedValue(null);

    await PATCH(
      makePatchRequest({ alertId: "alert-1" }),
      { params: Promise.resolve({ id: "org-1" }) },
    );

    expect(prisma.usageAlert.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: "org-1" }),
      }),
    );
  });

  it("calls findFirst with status: 'ACTIVE' to prevent dismissing already-dismissed alerts", async () => {
    const prisma = await getMockedPrisma();
    prisma.usageAlert.findFirst.mockResolvedValue(null);

    await PATCH(
      makePatchRequest({ alertId: "alert-1" }),
      { params: DEFAULT_PARAMS },
    );

    expect(prisma.usageAlert.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: "ACTIVE" }),
      }),
    );
  });

  it("sets dismissedBy to the admin's user ID from the session", async () => {
    const prisma = await getMockedPrisma();
    const requireAdmin = await getMockedAuth();
    requireAdmin.mockResolvedValue({ adminId: "admin-xyz", role: "OWNER", assignedOrganizationIds: [] });

    const existingAlert = { id: "alert-1", organizationId: "org-1", status: "ACTIVE" };
    const updatedAlert = { id: "alert-1", status: "DISMISSED", dismissedBy: "admin-xyz" };
    prisma.usageAlert.findFirst.mockResolvedValue(existingAlert);
    prisma.usageAlert.update.mockResolvedValue(updatedAlert);

    await PATCH(
      makePatchRequest({ alertId: "alert-1" }),
      { params: DEFAULT_PARAMS },
    );

    expect(prisma.usageAlert.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ dismissedBy: "admin-xyz" }),
      }),
    );
  });
});
