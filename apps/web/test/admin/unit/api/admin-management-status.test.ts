import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
}));

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  PERMISSIONS: {
    ADMIN_CHANGE_ROLE: "admin.change_role",
  },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    adminAuditLog: { create: vi.fn() },
    $transaction: vi.fn(),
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

import { PATCH } from "@/app/api/admin/admins/[id]/status/route";

async function getMockedRbac() {
  const mod = await import("@/lib/admin/rbac");
  return mod.requireAdminPermission as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
    adminAuditLog: { create: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

const OWNER_CONTEXT = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };

// Target admin lives on User; the API returns AdminStatus values
// ("ACTIVE"/"DEACTIVATED") at the surface, while the Prisma row carries
// User shape (`role: "admin"`, `adminRole`, UserStatus).
const TARGET_ADMIN = {
  id: "admin-2",
  name: "Bob Admin",
  email: "bob@example.com",
  role: "admin",
  adminRole: "ADMIN",
  status: "ACTIVE",
};

const params = Promise.resolve({ id: "admin-2" });

function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/admin/admins/admin-2/status", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/admin/admins/[id]/status", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue(TARGET_ADMIN);
    prisma.user.count.mockResolvedValue(1);
    prisma.$transaction.mockImplementation(
      async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma),
    );
    prisma.user.update.mockResolvedValue({ ...TARGET_ADMIN, status: "DECOMMISSIONED" });
    prisma.adminAuditLog.create.mockResolvedValue({});
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 for invalid body", async () => {
    const response = await PATCH(makeRequest({ status: "BANNED" }), { params });
    expect(response.status).toBe(400);
  });

  it("returns 404 when target admin not found", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue(null);

    const response = await PATCH(makeRequest({ status: "DEACTIVATED" }), { params });
    expect(response.status).toBe(404);
  });

  it("returns 400 when self-deactivation attempted", async () => {
    const selfParams = Promise.resolve({ id: "admin-1" });
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue({
      ...TARGET_ADMIN,
      id: "admin-1",
      adminRole: "OWNER",
    });

    const response = await PATCH(makeRequest({ status: "DEACTIVATED" }), {
      params: selfParams,
    });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toMatch(/self/i);
  });

  it("returns 400 when deactivating the last active OWNER", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue({ ...TARGET_ADMIN, id: "admin-2", adminRole: "OWNER" });
    prisma.user.count.mockResolvedValue(0);

    const response = await PATCH(makeRequest({ status: "DEACTIVATED" }), { params });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toMatch(/last.*OWNER/i);
  });

  it("returns 200 on successful deactivation", async () => {
    const response = await PATCH(makeRequest({ status: "DEACTIVATED" }), { params });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.ok).toBe(true);
  });

  it("returns 200 when reactivating an admin (no OWNER check needed)", async () => {
    const prisma = await getMockedPrisma();
    // User.status is UserStatus — DECOMMISSIONED is the counterpart of
    // AdminStatus.DEACTIVATED at the API boundary.
    prisma.user.findUnique.mockResolvedValue({ ...TARGET_ADMIN, status: "DECOMMISSIONED" });

    const response = await PATCH(makeRequest({ status: "ACTIVE" }), { params });
    expect(response.status).toBe(200);
    expect(prisma.user.count).not.toHaveBeenCalled();
  });

  it("emits an ADMIN_STATUS_CHANGED audit event", async () => {
    const auditMod = await import("@/lib/audit/log");
    const emitAdminAuditEvent = auditMod.emitAdminAuditEvent as ReturnType<
      typeof vi.fn
    >;

    await PATCH(makeRequest({ status: "DEACTIVATED" }), { params });

    expect(emitAdminAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "ADMIN_STATUS_CHANGED",
        actorId: "admin-1",
        targetUserId: "admin-2",
      }),
    );
  });

  it("returns 403 when caller lacks ADMIN_CHANGE_ROLE permission", async () => {
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );

    const response = await PATCH(makeRequest({ status: "DEACTIVATED" }), { params });
    expect(response.status).toBe(403);
  });
});
