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

vi.mock("@/lib/resend", () => ({
  sendAdminRoleChangedEmail: vi.fn(() => Promise.resolve()),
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

import { PATCH } from "@/app/api/admin/admins/[id]/role/route";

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

async function getMockedResend() {
  const mod = await import("@/lib/resend");
  return mod.sendAdminRoleChangedEmail as ReturnType<typeof vi.fn>;
}

const OWNER_CONTEXT = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };

// Target admin lives on User; the Prisma row uses `role: "admin"` +
// `adminRole` (the AdminRole enum on the User column).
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
  return new NextRequest("http://localhost/api/admin/admins/admin-2/role", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/admin/admins/[id]/role", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue(TARGET_ADMIN);
    prisma.user.count.mockResolvedValue(1); // one other OWNER remains
    prisma.$transaction.mockImplementation(
      async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma),
    );
    prisma.user.update.mockResolvedValue({ ...TARGET_ADMIN, adminRole: "CONTENT_MANAGER" });
    prisma.adminAuditLog.create.mockResolvedValue({});
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 for invalid body", async () => {
    const response = await PATCH(makeRequest({ role: "SUPERUSER" }), { params });
    expect(response.status).toBe(400);
  });

  it("returns 400 for missing role", async () => {
    const response = await PATCH(makeRequest({}), { params });
    expect(response.status).toBe(400);
  });

  it("returns 404 when target admin not found", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue(null);

    const response = await PATCH(makeRequest({ role: "CONTENT_MANAGER" }), { params });
    expect(response.status).toBe(404);
  });

  it("returns 400 when changing OWNER role would leave zero OWNERs", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue({ ...TARGET_ADMIN, adminRole: "OWNER" });
    prisma.user.count.mockResolvedValue(0);

    const response = await PATCH(makeRequest({ role: "ADMIN" }), { params });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toMatch(/last OWNER/i);
  });

  it("returns 200 and updates the role", async () => {
    const response = await PATCH(makeRequest({ role: "CONTENT_MANAGER" }), { params });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.ok).toBe(true);
  });

  it("emits an ADMIN_ROLE_CHANGED audit event", async () => {
    const auditMod = await import("@/lib/audit/log");
    const emitAdminAuditEvent = auditMod.emitAdminAuditEvent as ReturnType<
      typeof vi.fn
    >;

    await PATCH(makeRequest({ role: "CONTENT_MANAGER" }), { params });

    expect(emitAdminAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "ADMIN_ROLE_CHANGED",
        actorId: "admin-1",
        targetUserId: "admin-2",
      }),
    );
  });

  it("fires sendAdminRoleChangedEmail fire-and-forget", async () => {
    const sendAdminRoleChangedEmail = await getMockedResend();

    await PATCH(makeRequest({ role: "CONTENT_MANAGER" }), { params });
    await Promise.resolve();

    expect(sendAdminRoleChangedEmail).toHaveBeenCalledOnce();
    expect(sendAdminRoleChangedEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "bob@example.com",
        oldRole: "ADMIN",
        newRole: "CONTENT_MANAGER",
      }),
    );
  });

  it("returns 403 when caller lacks ADMIN_CHANGE_ROLE permission", async () => {
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );

    const response = await PATCH(makeRequest({ role: "ADMIN" }), { params });
    expect(response.status).toBe(403);
  });

  it("skips last-OWNER check when new role is also OWNER", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue({ ...TARGET_ADMIN, adminRole: "ADMIN" });

    const response = await PATCH(makeRequest({ role: "OWNER" }), { params });
    expect(response.status).toBe(200);
    expect(prisma.user.count).not.toHaveBeenCalled();
  });
});
