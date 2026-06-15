import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
}));

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  PERMISSIONS: {
    ORG_ASSIGN_ADMIN: "org.assign_admin",
  },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    user: { findUnique: vi.fn() },
    organization: { count: vi.fn() },
    adminOrganizationAssignment: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
    adminAuditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  };
  return { prisma };
});

vi.mock("@/lib/resend", () => ({
  sendAdminAssignmentChangedEmail: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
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

import { GET, PUT } from "@/app/api/admin/admins/[id]/assignments/route";

async function getMockedRbac() {
  const mod = await import("@/lib/admin/rbac");
  return mod.requireAdminPermission as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    user: { findUnique: ReturnType<typeof vi.fn> };
    organization: { count: ReturnType<typeof vi.fn> };
    adminOrganizationAssignment: {
      findMany: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
      createMany: ReturnType<typeof vi.fn>;
    };
    adminAuditLog: { create: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

async function getMockedResend() {
  const mod = await import("@/lib/resend");
  return mod.sendAdminAssignmentChangedEmail as ReturnType<typeof vi.fn>;
}

const OWNER_CONTEXT = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };

// Target admin is a User row with role="admin".
const TARGET_ADMIN = {
  id: "admin-2",
  name: "Bob Admin",
  email: "bob@example.com",
  role: "admin",
  adminRole: "ADMIN",
};

const ASSIGNMENT_ROWS = [
  {
    organizationId: "org-1",
    assignedAt: new Date("2025-03-01"),
    organization: { name: "Acme Corp" },
  },
  {
    organizationId: "org-2",
    assignedAt: new Date("2025-04-01"),
    organization: { name: "Beta Ltd" },
  },
];

const params = Promise.resolve({ id: "admin-2" });

function makeGetRequest(): NextRequest {
  return new NextRequest("http://localhost/api/admin/admins/admin-2/assignments");
}

function makePutRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/admin/admins/admin-2/assignments", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// GET
// ---------------------------------------------------------------------------

describe("GET /api/admin/admins/[id]/assignments", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue(TARGET_ADMIN);
    prisma.adminOrganizationAssignment.findMany.mockResolvedValue(ASSIGNMENT_ROWS);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with list of assignments", async () => {
    const response = await GET(makeGetRequest(), { params });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toHaveLength(2);
    expect(body.data[0]).toMatchObject({
      organizationId: "org-1",
      name: "Acme Corp",
    });
  });

  it("returns 404 when admin not found", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), { params });
    expect(response.status).toBe(404);
  });

  it("returns 403 when caller lacks ORG_ASSIGN_ADMIN permission", async () => {
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );

    const response = await GET(makeGetRequest(), { params });
    expect(response.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
// PUT
// ---------------------------------------------------------------------------

describe("PUT /api/admin/admins/[id]/assignments", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue(TARGET_ADMIN);
    // Always validate all org IDs as existing (unit test — not testing org existence)
    prisma.organization.count.mockImplementation(
      ({ where }: { where: { id: { in: string[] } } }) =>
        Promise.resolve(where.id.in.length),
    );
    prisma.$transaction.mockImplementation(
      async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma),
    );
    prisma.adminOrganizationAssignment.deleteMany.mockResolvedValue({ count: 2 });
    prisma.adminOrganizationAssignment.createMany.mockResolvedValue({ count: 2 });
    prisma.adminAuditLog.create.mockResolvedValue({});
    // For email: re-fetch org names after update
    prisma.adminOrganizationAssignment.findMany.mockResolvedValue([
      { organization: { name: "Acme Corp" } },
      { organization: { name: "Beta Ltd" } },
    ]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 for invalid body", async () => {
    const response = await PUT(makePutRequest({ organizationIds: "not-an-array" }), { params });
    expect(response.status).toBe(400);
  });

  it("returns 400 when some organization IDs are invalid", async () => {
    const prisma = await getMockedPrisma();
    prisma.organization.count.mockResolvedValue(1);

    const response = await PUT(
      makePutRequest({ organizationIds: ["org-1", "org-invalid"] }),
      { params },
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toContain("invalid");
  });

  it("returns 404 when target admin not found", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue(null);

    const response = await PUT(makePutRequest({ organizationIds: ["org-1"] }), { params });
    expect(response.status).toBe(404);
  });

  it("returns 200 on successful full-replace", async () => {
    const response = await PUT(
      makePutRequest({ organizationIds: ["org-1", "org-2"] }),
      { params },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.ok).toBe(true);
  });

  it("calls deleteMany then createMany inside a transaction", async () => {
    const prisma = await getMockedPrisma();

    await PUT(makePutRequest({ organizationIds: ["org-1", "org-2"] }), { params });

    expect(prisma.adminOrganizationAssignment.deleteMany).toHaveBeenCalledWith({
      where: { userId: "admin-2" },
    });
    expect(prisma.adminOrganizationAssignment.createMany).toHaveBeenCalledWith({
      data: [
        { userId: "admin-2", organizationId: "org-1", assignedByUserId: "admin-1" },
        { userId: "admin-2", organizationId: "org-2", assignedByUserId: "admin-1" },
      ],
    });
  });

  it("accepts empty organizationIds (clears all assignments)", async () => {
    const prisma = await getMockedPrisma();
    prisma.adminOrganizationAssignment.findMany.mockResolvedValue([]);

    const response = await PUT(makePutRequest({ organizationIds: [] }), { params });
    expect(response.status).toBe(200);
    expect(prisma.adminOrganizationAssignment.createMany).toHaveBeenCalledWith({
      data: [],
    });
  });

  it("emits an audit event for the assignment update", async () => {
    const auditMod = await import("@/lib/audit/log");
    const emitAdminAuditEvent = auditMod.emitAdminAuditEvent as ReturnType<
      typeof vi.fn
    >;

    await PUT(makePutRequest({ organizationIds: ["org-1"] }), { params });

    expect(emitAdminAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "ADMIN_STATUS_CHANGED",
        actorId: "admin-1",
        targetUserId: "admin-2",
        metadata: expect.objectContaining({ action: "assignments_updated" }),
      }),
    );
  });

  it("fires sendAdminAssignmentChangedEmail fire-and-forget", async () => {
    const sendAdminAssignmentChangedEmail = await getMockedResend();

    await PUT(makePutRequest({ organizationIds: ["org-1", "org-2"] }), { params });
    await Promise.resolve();

    expect(sendAdminAssignmentChangedEmail).toHaveBeenCalledOnce();
    expect(sendAdminAssignmentChangedEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "bob@example.com",
        organizationNames: ["Acme Corp", "Beta Ltd"],
      }),
    );
  });

  it("returns 403 when caller lacks ORG_ASSIGN_ADMIN permission", async () => {
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );

    const response = await PUT(makePutRequest({ organizationIds: [] }), { params });
    expect(response.status).toBe(403);
  });
});
