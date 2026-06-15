import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
}));

vi.mock("@/utils/auth", () => ({ getUser: vi.fn() }));
vi.mock("@/lib/curriculum/manage-membership", () => ({
  requireActiveCurriculumManageMembership: vi.fn(),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    organizationMember: { findFirst: vi.fn(), update: vi.fn() },
    adminAuditLog: { create: vi.fn() },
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

import { PATCH } from "@/app/api/curriculum/manage/members/[memberId]/suspend/route";
import { getUser } from "@/utils/auth";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { prisma } from "@/lib/prisma";

const mockGetUser = getUser as ReturnType<typeof vi.fn>;
const mockAccess = requireActiveCurriculumManageMembership as ReturnType<typeof vi.fn>;
const mockPrisma = prisma as unknown as {
  organizationMember: { findFirst: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  adminAuditLog: { create: ReturnType<typeof vi.fn> };
  $transaction: ReturnType<typeof vi.fn>;
};

const ORG_ID = "org-1";
const ACTOR_ID = "user-admin";

function makeRequest() {
  return new Request("http://localhost/api/curriculum/manage/members/mem-1/suspend", {
    method: "PATCH",
  });
}
function makeParams() {
  return { params: Promise.resolve({ memberId: "mem-1" }) };
}

describe("PATCH /api/curriculum/manage/members/[memberId]/suspend", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ userId: ACTOR_ID });
    mockAccess.mockResolvedValue({
      membership: {
        id: "mem-admin",
        organizationId: ORG_ID,
        userId: ACTOR_ID,
        role: "ORG_ADMIN",
        status: "ACTIVE",
        suspended: false,
      },
    });
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: typeof mockPrisma) => unknown) => fn(mockPrisma));
  });

  afterEach(() => vi.restoreAllMocks());

  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ userId: null });
    const res = await PATCH(makeRequest(), makeParams());
    expect(res.status).toBe(401);
  });

  it("returns 403 when user is TEACHER", async () => {
    mockAccess.mockResolvedValue({
      membership: { id: "mem-t", organizationId: ORG_ID, userId: ACTOR_ID, role: "TEACHER", status: "ACTIVE", suspended: false },
    });
    const res = await PATCH(makeRequest(), makeParams());
    expect(res.status).toBe(403);
  });

  it("returns 404 when member not found", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue(null);
    const res = await PATCH(makeRequest(), makeParams());
    expect(res.status).toBe(404);
  });

  it("returns 400 when member is INVITED", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: "mem-1", userId: "user-1", role: "STUDENT", status: "INVITED", suspended: false,
    });
    const res = await PATCH(makeRequest(), makeParams());
    expect(res.status).toBe(400);
  });

  it("returns 400 when member is REMOVED", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: "mem-1", userId: "user-1", role: "STUDENT", status: "REMOVED", suspended: false,
    });
    const res = await PATCH(makeRequest(), makeParams());
    expect(res.status).toBe(400);
  });

  it("returns 400 when trying to suspend yourself", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: "mem-admin", userId: ACTOR_ID, role: "ORG_ADMIN", status: "ACTIVE", suspended: false,
    });
    const res = await PATCH(makeRequest(), makeParams());
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/yourself/i);
  });

  it("returns 400 when trying to suspend another ORG_ADMIN", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: "mem-1", userId: "user-other", role: "ORG_ADMIN", status: "ACTIVE", suspended: false,
    });
    const res = await PATCH(makeRequest(), makeParams());
    expect(res.status).toBe(400);
  });

  it("suspends an active member", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: "mem-1", userId: "user-1", role: "STUDENT", status: "ACTIVE", suspended: false, invitedEmail: "s@test.com",
    });
    mockPrisma.organizationMember.update.mockResolvedValue({ id: "mem-1", suspended: true });
    mockPrisma.adminAuditLog.create.mockResolvedValue({ id: "audit-1" });

    const res = await PATCH(makeRequest(), makeParams());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.suspended).toBe(true);
    expect(mockPrisma.organizationMember.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { suspended: true } }),
    );
  });

  it("unsuspends a suspended member", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: "mem-1", userId: "user-1", role: "STUDENT", status: "ACTIVE", suspended: true, invitedEmail: "s@test.com",
    });
    mockPrisma.organizationMember.update.mockResolvedValue({ id: "mem-1", suspended: false });
    mockPrisma.adminAuditLog.create.mockResolvedValue({ id: "audit-1" });

    const res = await PATCH(makeRequest(), makeParams());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data.suspended).toBe(false);
  });
});
