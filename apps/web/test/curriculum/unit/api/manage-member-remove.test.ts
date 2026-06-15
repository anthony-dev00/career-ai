import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
}));

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/curriculum/manage-membership", () => ({
  requireActiveCurriculumManageMembership: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    organizationMember: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    classEnrollment: {
      updateMany: vi.fn(),
    },
    userInvite: {
      updateMany: vi.fn(),
    },
    pendingClassEnrollment: {
      deleteMany: vi.fn(),
    },
    adminAuditLog: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  return { prisma };
});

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
// Imports
// ---------------------------------------------------------------------------

import { DELETE } from "@/app/api/curriculum/manage/members/[memberId]/route";

import { getUser } from "@/utils/auth";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { prisma } from "@/lib/prisma";

const mockGetUser = getUser as ReturnType<typeof vi.fn>;
const mockAccess = requireActiveCurriculumManageMembership as ReturnType<typeof vi.fn>;
const mockPrisma = prisma as unknown as {
  organizationMember: { findFirst: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  classEnrollment: { updateMany: ReturnType<typeof vi.fn> };
  userInvite: { updateMany: ReturnType<typeof vi.fn> };
  pendingClassEnrollment: { deleteMany: ReturnType<typeof vi.fn> };
  adminAuditLog: { create: ReturnType<typeof vi.fn> };
  $transaction: ReturnType<typeof vi.fn>;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ORG_ID = "org-1";
const ACTOR_USER_ID = "user-admin";
const ACTOR_MEMBERSHIP_ID = "mem-admin";
const TARGET_MEMBER_ID = "mem-student";
const TARGET_USER_ID = "user-student";

function makeRequest() {
  return new Request("http://localhost/api/curriculum/manage/members/mem-student", {
    method: "DELETE",
  });
}

function makeParams() {
  return { params: Promise.resolve({ memberId: TARGET_MEMBER_ID }) };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("DELETE /api/curriculum/manage/members/[memberId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ userId: ACTOR_USER_ID });
    mockAccess.mockResolvedValue({
      membership: {
        id: ACTOR_MEMBERSHIP_ID,
        organizationId: ORG_ID,
        userId: ACTOR_USER_ID,
        role: "ORG_ADMIN",
        status: "ACTIVE",
        suspended: false,
      },
    });
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: typeof mockPrisma) => unknown) => {
      return fn(mockPrisma);
    });
    mockPrisma.pendingClassEnrollment.deleteMany.mockResolvedValue({ count: 0 });
  });

  afterEach(() => vi.restoreAllMocks());

  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ userId: null });
    const res = await DELETE(makeRequest(), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 403 when user is not ORG_ADMIN", async () => {
    mockAccess.mockResolvedValue({
      membership: {
        id: ACTOR_MEMBERSHIP_ID,
        organizationId: ORG_ID,
        userId: ACTOR_USER_ID,
        role: "TEACHER",
        status: "ACTIVE",
        suspended: false,
      },
    });
    const res = await DELETE(makeRequest(), makeParams());
    expect(res.status).toBe(403);
  });

  it("returns 404 when member not found", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue(null);
    const res = await DELETE(makeRequest(), makeParams());
    expect(res.status).toBe(404);
  });

  it("returns 400 when trying to self-remove", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: ACTOR_MEMBERSHIP_ID,
      userId: ACTOR_USER_ID,
      role: "ORG_ADMIN",
      status: "ACTIVE",
      invitedEmail: "admin@test.com",
    });
    const res = await DELETE(makeRequest(), makeParams());
    expect(res.status).toBe(400);
  });

  it("returns 400 when trying to remove another ORG_ADMIN", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: TARGET_MEMBER_ID,
      userId: "user-other-admin",
      role: "ORG_ADMIN",
      status: "ACTIVE",
      invitedEmail: "other@test.com",
    });
    const res = await DELETE(makeRequest(), makeParams());
    expect(res.status).toBe(400);
  });

  it("returns 409 when member already REMOVED", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: TARGET_MEMBER_ID,
      userId: TARGET_USER_ID,
      role: "STUDENT",
      status: "REMOVED",
      invitedEmail: "student@test.com",
    });
    const res = await DELETE(makeRequest(), makeParams());
    expect(res.status).toBe(409);
  });

  it("removes member and cascades enrollments", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: TARGET_MEMBER_ID,
      userId: TARGET_USER_ID,
      role: "STUDENT",
      status: "ACTIVE",
      invitedEmail: "student@test.com",
    });
    mockPrisma.organizationMember.update.mockResolvedValue({ id: TARGET_MEMBER_ID });
    mockPrisma.classEnrollment.updateMany.mockResolvedValue({ count: 3 });
    mockPrisma.userInvite.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.adminAuditLog.create.mockResolvedValue({ id: "audit-1" });

    const res = await DELETE(makeRequest(), makeParams());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.removed).toBe(true);
    expect(body.data.enrollmentsDeactivated).toBe(3);
    expect(body.data.invitesRevoked).toBe(0);

    expect(mockPrisma.organizationMember.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: TARGET_MEMBER_ID },
        data: { status: "REMOVED" },
      }),
    );
    expect(mockPrisma.classEnrollment.updateMany).toHaveBeenCalled();
    expect(mockPrisma.userInvite.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          email: "student@test.com",
          organizationId: ORG_ID,
          revokedAt: null,
          redeemedAt: null,
        }),
      }),
    );
    const auditMod = await import("@/lib/audit/log");
    const emitAuditEvent = auditMod.emitAuditEvent as ReturnType<typeof vi.fn>;
    expect(emitAuditEvent).toHaveBeenCalled();
  });

  it("removes an INVITED member (no userId, no enrollment cascade)", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: TARGET_MEMBER_ID,
      userId: null,
      role: "STUDENT",
      status: "INVITED",
      invitedEmail: "pending@test.com",
    });
    mockPrisma.organizationMember.update.mockResolvedValue({ id: TARGET_MEMBER_ID });
    mockPrisma.classEnrollment.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.userInvite.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.adminAuditLog.create.mockResolvedValue({ id: "audit-1" });

    const res = await DELETE(makeRequest(), makeParams());
    expect(res.status).toBe(200);
    expect(mockPrisma.classEnrollment.updateMany).not.toHaveBeenCalled();
    const body = await res.json();
    expect(body.data.enrollmentsDeactivated).toBe(0);
    expect(body.data.invitesRevoked).toBe(1);
    expect(mockPrisma.userInvite.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          email: "pending@test.com",
          organizationId: ORG_ID,
        }),
      }),
    );
  });

  it("clears queued pending class enrollments when revoking an INVITED member", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: TARGET_MEMBER_ID,
      userId: null,
      role: "STUDENT",
      status: "INVITED",
      invitedEmail: "pending@test.com",
    });
    mockPrisma.organizationMember.update.mockResolvedValue({ id: TARGET_MEMBER_ID });
    mockPrisma.classEnrollment.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.userInvite.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.pendingClassEnrollment.deleteMany.mockResolvedValue({ count: 2 });
    mockPrisma.adminAuditLog.create.mockResolvedValue({ id: "audit-1" });

    const res = await DELETE(makeRequest(), makeParams());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.pendingClassEnrollmentsCleared).toBe(2);
    expect(mockPrisma.pendingClassEnrollment.deleteMany).toHaveBeenCalledWith({
      where: {
        organizationId: ORG_ID,
        invitedEmail: "pending@test.com",
      },
    });
  });
});
