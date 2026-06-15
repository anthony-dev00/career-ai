import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler imports
// ---------------------------------------------------------------------------

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
}));

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  PERMISSIONS: {
    ADMIN_INVITE: "admin.invite",
    ADMIN_REMOVE: "admin.remove",
  },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    userInvite: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    adminAuditLog: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  return { prisma };
});

vi.mock("@/lib/resend", () => ({
  sendAdminInviteEmail: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/crypto", () => ({
  generateInviteToken: vi.fn(() => "a".repeat(64)),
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

// ---------------------------------------------------------------------------
// Handler imports — after mocks
// ---------------------------------------------------------------------------

import { POST as POST_INVITE } from "@/app/api/admin/admins/invite/route";
import { POST as POST_REVOKE } from "@/app/api/admin/admins/invite/[id]/revoke/route";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

async function getMockedRbac() {
  const mod = await import("@/lib/admin/rbac");
  return mod.requireAdminPermission as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    userInvite: {
      findFirst: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    adminAuditLog: {
      create: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

async function getMockedResend() {
  const mod = await import("@/lib/resend");
  return mod.sendAdminInviteEmail as ReturnType<typeof vi.fn>;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const OWNER_CONTEXT = { adminId: "admin-1", role: "OWNER", assignedOrganizationIds: [] };

// Admin invites are unified onto UserInvite. The route surfaces `adminRole`
// as `role` in the API response; the underlying Prisma row carries
// `adminRole` directly.
const CREATED_INVITE = {
  id: "invite-1",
  token: "a".repeat(64),
  email: "newadmin@example.com",
  name: "New Admin",
  adminRole: "ADMIN",
  organizationId: null,
  expiresAt: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
  createdAt: new Date(),
  redeemedAt: null,
  revokedAt: null,
  createdByUserId: "admin-1",
  revokedByUserId: null,
  userId: null,
  updatedAt: new Date(),
};

function makeInviteRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/admin/admins/invite", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeRevokeRequest(): NextRequest {
  return new NextRequest("http://localhost/api/admin/admins/invite/invite-1/revoke", {
    method: "POST",
  });
}

// ---------------------------------------------------------------------------
// POST /api/admin/admins/invite
// ---------------------------------------------------------------------------

describe("POST /api/admin/admins/invite", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);

    const prisma = await getMockedPrisma();
    prisma.$transaction.mockImplementation(
      async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma),
    );
    prisma.userInvite.findFirst.mockResolvedValue(null);
    prisma.userInvite.create.mockResolvedValue(CREATED_INVITE);
    prisma.adminAuditLog.create.mockResolvedValue({});
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 for missing fields", async () => {
    const response = await POST_INVITE(makeInviteRequest({ email: "bad" }));
    expect(response.status).toBe(400);
  });

  it("returns 400 when role is OWNER", async () => {
    const response = await POST_INVITE(
      makeInviteRequest({
        email: "owner@example.com",
        name: "Owner",
        role: "OWNER",
      }),
    );
    expect(response.status).toBe(400);
  });

  it("returns 400 for invalid role", async () => {
    const response = await POST_INVITE(
      makeInviteRequest({
        email: "admin@example.com",
        name: "Admin",
        role: "SUPERUSER",
      }),
    );
    expect(response.status).toBe(400);
  });

  it("creates invite and returns 200 with invite data", async () => {
    const response = await POST_INVITE(
      makeInviteRequest({
        email: "newadmin@example.com",
        name: "New Admin",
        role: "ADMIN",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toBeDefined();
    expect(body.data.email).toBe("newadmin@example.com");
    expect(body.data.role).toBe("ADMIN");
  });

  it("emits an ADMIN_INVITE_CREATED audit event", async () => {
    const auditMod = await import("@/lib/audit/log");
    const emitAdminAuditEvent = auditMod.emitAdminAuditEvent as ReturnType<
      typeof vi.fn
    >;

    await POST_INVITE(
      makeInviteRequest({
        email: "newadmin@example.com",
        name: "New Admin",
        role: "ADMIN",
      }),
    );

    expect(emitAdminAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "ADMIN_INVITE_CREATED",
        actorId: "admin-1",
      }),
    );
  });

  it("fires sendAdminInviteEmail on success", async () => {
    const sendAdminInviteEmail = await getMockedResend();

    await POST_INVITE(
      makeInviteRequest({
        email: "newadmin@example.com",
        name: "New Admin",
        role: "ADMIN",
      }),
    );

    // Fire-and-forget — wait a tick for the void promise
    await Promise.resolve();
    expect(sendAdminInviteEmail).toHaveBeenCalledOnce();
  });

  it("returns existing invite without rotating token when active invite exists and resend is not set", async () => {
    const prisma = await getMockedPrisma();
    prisma.userInvite.findFirst.mockResolvedValue(CREATED_INVITE);
    const sendAdminInviteEmail = await getMockedResend();

    const response = await POST_INVITE(
      makeInviteRequest({
        email: "newadmin@example.com",
        name: "New Admin",
        role: "ADMIN",
      }),
    );

    expect(response.status).toBe(200);
    expect(prisma.userInvite.create).not.toHaveBeenCalled();
    expect(prisma.userInvite.update).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(sendAdminInviteEmail).not.toHaveBeenCalled();
  });

  it("rotates token and sends email when resend is true", async () => {
    const prisma = await getMockedPrisma();
    prisma.userInvite.findFirst.mockResolvedValue(CREATED_INVITE);
    prisma.userInvite.update.mockResolvedValue({ ...CREATED_INVITE, token: "b".repeat(64) });
    const sendAdminInviteEmail = await getMockedResend();

    await POST_INVITE(
      makeInviteRequest({
        email: "newadmin@example.com",
        name: "New Admin",
        role: "ADMIN",
        resend: true,
      }),
    );

    expect(prisma.userInvite.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ adminRole: "ADMIN" }),
      }),
    );
    await Promise.resolve();
    expect(sendAdminInviteEmail).toHaveBeenCalledOnce();
    expect(sendAdminInviteEmail).toHaveBeenCalledWith(
      expect.objectContaining({ role: "ADMIN" }),
    );
  });

  it("returns 403 when caller lacks ADMIN_INVITE permission", async () => {
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );

    const response = await POST_INVITE(
      makeInviteRequest({ email: "a@example.com", name: "A", role: "ADMIN" }),
    );
    expect(response.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
// POST /api/admin/admins/invite/[id]/revoke
// ---------------------------------------------------------------------------

describe("POST /api/admin/admins/invite/[id]/revoke", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockResolvedValue(OWNER_CONTEXT);

    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue({
      id: "invite-1",
      adminRole: "ADMIN",
      redeemedAt: null,
      revokedAt: null,
    });
    prisma.$transaction.mockResolvedValue([{}, {}]);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const params = Promise.resolve({ id: "invite-1" });

  it("returns 404 when invite not found", async () => {
    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue(null);

    const response = await POST_REVOKE(makeRevokeRequest(), { params });
    expect(response.status).toBe(404);
  });

  it("returns 409 when invite already redeemed", async () => {
    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue({
      id: "invite-1",
      adminRole: "ADMIN",
      redeemedAt: new Date(),
      revokedAt: null,
    });

    const response = await POST_REVOKE(makeRevokeRequest(), { params });
    expect(response.status).toBe(409);
  });

  it("returns 200 noop when invite already revoked", async () => {
    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue({
      id: "invite-1",
      adminRole: "ADMIN",
      redeemedAt: null,
      revokedAt: new Date(),
    });

    const response = await POST_REVOKE(makeRevokeRequest(), { params });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.noop).toBe(true);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("revokes invite and emits ADMIN_INVITE_REVOKED audit event", async () => {
    const prisma = await getMockedPrisma();
    const auditMod = await import("@/lib/audit/log");
    const emitAdminAuditEvent = auditMod.emitAdminAuditEvent as ReturnType<
      typeof vi.fn
    >;

    const response = await POST_REVOKE(makeRevokeRequest(), { params });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.ok).toBe(true);
    expect(prisma.userInvite.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "invite-1" },
        data: expect.objectContaining({
          revokedAt: expect.any(Date),
          revokedByUserId: "admin-1",
        }),
      }),
    );
    expect(emitAdminAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "ADMIN_INVITE_REVOKED",
        actorId: "admin-1",
      }),
    );
  });

  it("returns 403 when caller lacks ADMIN_REMOVE permission", async () => {
    const requireAdminPermission = await getMockedRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );

    const response = await POST_REVOKE(makeRevokeRequest(), { params });
    expect(response.status).toBe(403);
  });
});
