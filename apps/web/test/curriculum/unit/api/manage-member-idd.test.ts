import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "corr_idd" })),
  emitAdminAuditEvent: vi.fn(async () => ({ correlationId: "corr_idd" })),
}));

// The route imports `logCurriculumAudit`, which under the hood calls
// `emitAuditEvent` from @/lib/audit/log — but pulling the real wrapper would
// drag in @thorneai/types/audit metadata at module load. Mock the wrapper
// directly so we can assert "audit was attempted" without booting that chain.
vi.mock("@/lib/curriculum/audit", async () => {
  const actions = await import("@/lib/curriculum/audit-actions");
  return {
    ...actions,
    logCurriculumAudit: vi.fn(async () => undefined),
  };
});

vi.mock("@/utils/auth", () => ({ getUser: vi.fn() }));
vi.mock("@/lib/curriculum/manage-membership", () => ({
  requireActiveCurriculumManageMembership: vi.fn(),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    organizationMember: { findFirst: vi.fn(), update: vi.fn() },
    session: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
    adminAuditLog: { create: vi.fn() },
    organizationAuditLog: { create: vi.fn() },
    $transaction: vi.fn(),
  };
  return { prisma };
});
vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (err: unknown) =>
    new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Error" }),
      { status: 500 },
    ),
}));

import { PATCH } from "@/app/api/curriculum/manage/members/[memberId]/idd/route";
import { getUser } from "@/utils/auth";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { prisma } from "@/lib/prisma";
import { logCurriculumAudit } from "@/lib/curriculum/audit";

const mockGetUser = getUser as ReturnType<typeof vi.fn>;
const mockAccess = requireActiveCurriculumManageMembership as ReturnType<typeof vi.fn>;
const mockAudit = logCurriculumAudit as ReturnType<typeof vi.fn>;
const mockPrisma = prisma as unknown as {
  organizationMember: {
    findFirst: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  session: { deleteMany: ReturnType<typeof vi.fn> };
  $transaction: ReturnType<typeof vi.fn>;
};

const ORG_ID = "org-1";
const ACTOR_ID = "user-admin";

function req(body: unknown) {
  return new Request(
    "http://localhost/api/curriculum/manage/members/mem-1/idd",
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}
const params = () => ({ params: Promise.resolve({ memberId: "mem-1" }) });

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
  mockPrisma.$transaction.mockImplementation(
    async (fn: (tx: typeof mockPrisma) => unknown) => fn(mockPrisma),
  );
});
afterEach(() => vi.restoreAllMocks());

describe("PATCH /api/curriculum/manage/members/[memberId]/idd", () => {
  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValue({ userId: null });
    const res = await PATCH(req({ isIDD: true }), params());
    expect(res.status).toBe(401);
  });

  it("returns 403 when caller is TEACHER (only ORG_ADMIN may flip the flag)", async () => {
    mockAccess.mockResolvedValue({
      membership: {
        id: "mem-t",
        organizationId: ORG_ID,
        userId: ACTOR_ID,
        role: "TEACHER",
        status: "ACTIVE",
        suspended: false,
      },
    });
    const res = await PATCH(req({ isIDD: true }), params());
    expect(res.status).toBe(403);
  });

  it("returns 400 when target member is not a STUDENT", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: "mem-1",
      userId: "u_t",
      role: "TEACHER",
      isIDD: false,
      invitedEmail: "t@example.com",
    });
    const res = await PATCH(req({ isIDD: true }), params());
    expect(res.status).toBe(400);
    expect(mockPrisma.organizationMember.update).not.toHaveBeenCalled();
  });

  it("short-circuits when value already matches (no write, no audit, no session revoke)", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: "mem-1",
      userId: "u_s",
      role: "STUDENT",
      isIDD: true,
      invitedEmail: "s@example.com",
    });
    const res = await PATCH(req({ isIDD: true }), params());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.changed).toBe(false);
    expect(mockPrisma.organizationMember.update).not.toHaveBeenCalled();
    expect(mockPrisma.session.deleteMany).not.toHaveBeenCalled();
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it("flips flag, revokes sessions, and writes an audit row", async () => {
    mockPrisma.organizationMember.findFirst.mockResolvedValue({
      id: "mem-1",
      userId: "u_s",
      role: "STUDENT",
      isIDD: false,
      invitedEmail: "s@example.com",
    });
    const res = await PATCH(req({ isIDD: true }), params());
    expect(res.status).toBe(200);
    expect(mockPrisma.organizationMember.update).toHaveBeenCalledWith({
      where: { id: "mem-1" },
      data: { isIDD: true },
    });
    expect(mockPrisma.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u_s" },
    });
    expect(mockAudit).toHaveBeenCalledTimes(1);
    // logCurriculumAudit signature: (tx, { actorId, organizationId, action, target, details })
    const auditArgs = mockAudit.mock.calls[0]?.[1];
    expect(auditArgs).toMatchObject({
      organizationId: ORG_ID,
      actorId: ACTOR_ID,
      action: "curriculum.idd_changed",
      target: "mem-1",
    });
    expect(auditArgs.details).toMatchObject({ previous: false, isIDD: true });
  });

  it("rejects malformed bodies with 400", async () => {
    const res = await PATCH(req({ isIDD: "yes" }), params());
    expect(res.status).toBe(400);
  });
});
