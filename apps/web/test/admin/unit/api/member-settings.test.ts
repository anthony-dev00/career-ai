import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler import
// ---------------------------------------------------------------------------

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
}));

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  PERMISSIONS: { POOL_SET_CAP: "pool.set_cap" },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    organizationMember: {
      findUnique: vi.fn(),
      update: vi.fn(),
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
// Handler import — after mocks
// ---------------------------------------------------------------------------

import { PATCH } from "@/app/api/admin/organizations/[id]/members/[memberId]/cap/route";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

async function getMockedAuth() {
  const mod = await import("@/lib/admin/rbac");
  return mod.requireAdminPermission as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    organizationMember: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    adminAuditLog: {
      create: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

async function getMockedAudit() {
  const mod = await import("@/lib/audit/log");
  return {
    emitAuditEvent: mod.emitAuditEvent as ReturnType<typeof vi.fn>,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ORG_ID = "org-1";
const MEMBER_ID = "member-1";
const BASE_URL = `http://localhost/api/admin/organizations/${ORG_ID}/members/${MEMBER_ID}/cap`;
const DEFAULT_PARAMS = Promise.resolve({ id: ORG_ID, memberId: MEMBER_ID });
const DEFAULT_CONTEXT = { adminId: "admin-123", role: "OWNER", assignedOrganizationIds: [] };

const EXISTING_MEMBER = {
  id: MEMBER_ID,
  organizationId: ORG_ID,
  suspended: false,
  dailySessionLimitsOverride: null,
  maxConcurrentSessionsOverride: null,
};

const UPDATED_MEMBER_BASE: {
  id: string;
  userId: string;
  organizationId: string;
  suspended: boolean;
  dailySessionLimitsOverride: Record<string, number> | null;
  maxConcurrentSessionsOverride: number | null;
} = {
  id: MEMBER_ID,
  userId: "user-1",
  organizationId: ORG_ID,
  suspended: false,
  dailySessionLimitsOverride: null,
  maxConcurrentSessionsOverride: null,
};

function makePatchRequest(body: unknown): Request {
  return new Request(BASE_URL, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeUpdatedMember(memberOverrides: Partial<typeof UPDATED_MEMBER_BASE> = {}) {
  return { ...UPDATED_MEMBER_BASE, ...memberOverrides };
}

// ---------------------------------------------------------------------------
// PATCH /admin/organizations/[id]/members/[memberId]/cap
// ---------------------------------------------------------------------------

describe("PATCH /admin/organizations/[id]/members/[memberId]/cap", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const requireAdminPermission = await getMockedAuth();
    requireAdminPermission.mockResolvedValue(DEFAULT_CONTEXT);
    const prisma = await getMockedPrisma();
    prisma.organizationMember.findUnique.mockResolvedValue(EXISTING_MEMBER);
    prisma.organizationMember.update.mockResolvedValue(makeUpdatedMember());
    const { emitAuditEvent } = await getMockedAudit();
    emitAuditEvent.mockResolvedValue({ correlationId: "test-correlation" });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // -------------------------------------------------------------------------
  // Suspend / unsuspend
  // -------------------------------------------------------------------------

  it("returns 200 with updated member when suspending a member", async () => {
    const prisma = await getMockedPrisma();
    prisma.organizationMember.update.mockResolvedValue(
      makeUpdatedMember({ suspended: true }),
    );

    const response = await PATCH(
      makePatchRequest({ suspended: true }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.member).toBeDefined();
    expect(body.member.suspended).toBe(true);
  });

  it("returns 200 with updated member when unsuspending a member", async () => {
    const prisma = await getMockedPrisma();
    prisma.organizationMember.findUnique.mockResolvedValue({
      ...EXISTING_MEMBER,
      suspended: true,
    });
    prisma.organizationMember.update.mockResolvedValue(
      makeUpdatedMember({ suspended: false }),
    );

    const response = await PATCH(
      makePatchRequest({ suspended: false }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.member.suspended).toBe(false);
  });

  // -------------------------------------------------------------------------
  // Session limit overrides
  // -------------------------------------------------------------------------

  it("returns 200 when updating dailySessionLimitsOverride", async () => {
    const limits = { speech_session: 5, practice_session: 3 };
    const prisma = await getMockedPrisma();
    prisma.organizationMember.update.mockResolvedValue(
      makeUpdatedMember({ dailySessionLimitsOverride: limits }),
    );

    const response = await PATCH(
      makePatchRequest({ dailySessionLimitsOverride: limits }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.member.dailySessionLimitsOverride).toEqual(limits);
  });

  it("returns 200 when updating maxConcurrentSessionsOverride", async () => {
    const prisma = await getMockedPrisma();
    prisma.organizationMember.update.mockResolvedValue(
      makeUpdatedMember({ maxConcurrentSessionsOverride: 2 }),
    );

    const response = await PATCH(
      makePatchRequest({ maxConcurrentSessionsOverride: 2 }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.member.maxConcurrentSessionsOverride).toBe(2);
  });

  it("returns 200 (not 400) when setting dailySessionLimitsOverride to null (clearing override)", async () => {
    const response = await PATCH(
      makePatchRequest({ dailySessionLimitsOverride: null }),
      { params: DEFAULT_PARAMS },
    );

    expect(response.status).toBe(200);
  });

  // -------------------------------------------------------------------------
  // Validation errors
  // -------------------------------------------------------------------------

  it("returns 400 with { error: 'No fields to update' } when body is empty", async () => {
    const response = await PATCH(
      makePatchRequest({}),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("No fields to update");
  });

  it("returns 400 when maxConcurrentSessionsOverride is negative (nonnegative constraint)", async () => {
    const response = await PATCH(
      makePatchRequest({ maxConcurrentSessionsOverride: -1 }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid payload");
  });

  it("returns 400 when maxConcurrentSessionsOverride is a float", async () => {
    const response = await PATCH(
      makePatchRequest({ maxConcurrentSessionsOverride: 1.5 }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid payload");
  });

  // -------------------------------------------------------------------------
  // Member not found / wrong org
  // -------------------------------------------------------------------------

  it("returns 404 when member belongs to a different organization", async () => {
    const prisma = await getMockedPrisma();
    prisma.organizationMember.findUnique.mockResolvedValue({
      id: MEMBER_ID,
      organizationId: "OTHER-org",
      suspended: false,
      dailySessionLimitsOverride: null,
      maxConcurrentSessionsOverride: null,
    });

    const response = await PATCH(
      makePatchRequest({ suspended: true }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Member not found");
  });

  it("returns 404 when member does not exist (findUnique returns null)", async () => {
    const prisma = await getMockedPrisma();
    prisma.organizationMember.findUnique.mockResolvedValue(null);

    const response = await PATCH(
      makePatchRequest({ suspended: true }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Member not found");
  });

  // -------------------------------------------------------------------------
  // Audit log
  // -------------------------------------------------------------------------

  it("emits a MEMBER_CAP_UPDATED audit event", async () => {
    const { emitAuditEvent } = await getMockedAudit();

    await PATCH(
      makePatchRequest({ suspended: true }),
      { params: DEFAULT_PARAMS },
    );

    expect(emitAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ event: "MEMBER_CAP_UPDATED" }),
    );
  });

  it("audit metadata includes previous member state", async () => {
    const { emitAuditEvent } = await getMockedAudit();
    const prisma = await getMockedPrisma();
    prisma.organizationMember.findUnique.mockResolvedValue({
      ...EXISTING_MEMBER,
      suspended: false,
      dailySessionLimitsOverride: null,
      maxConcurrentSessionsOverride: null,
    });

    await PATCH(
      makePatchRequest({ suspended: true }),
      { params: DEFAULT_PARAMS },
    );

    const emitCall = emitAuditEvent.mock.calls[0]?.[0] as {
      metadata: { previous: Record<string, unknown> };
    };
    expect(emitCall.metadata.previous).toMatchObject({
      suspended: false,
      dailySessionLimitsOverride: null,
      maxConcurrentSessionsOverride: null,
    });
  });

  it("audit metadata carries the memberId", async () => {
    const { emitAuditEvent } = await getMockedAudit();

    await PATCH(
      makePatchRequest({ suspended: true }),
      { params: DEFAULT_PARAMS },
    );

    const emitCall = emitAuditEvent.mock.calls[0]?.[0] as {
      metadata: { memberId: string };
    };
    expect(emitCall.metadata.memberId).toBe(MEMBER_ID);
  });

  it("audit actorId is taken from the RBAC context", async () => {
    const requireAdminPermission = await getMockedAuth();
    requireAdminPermission.mockResolvedValue({
      adminId: "admin-xyz",
      role: "OWNER",
      assignedOrganizationIds: [],
    });
    const { emitAuditEvent } = await getMockedAudit();

    await PATCH(
      makePatchRequest({ suspended: true }),
      { params: DEFAULT_PARAMS },
    );

    const emitCall = emitAuditEvent.mock.calls[0]?.[0] as { actorId: string };
    expect(emitCall.actorId).toBe("admin-xyz");
  });

  // -------------------------------------------------------------------------
  // Cross-post + emit shape
  // -------------------------------------------------------------------------

  it("cross-posts to AdminAuditLog (org-admin should see Thorne staff edits)", async () => {
    const { emitAuditEvent } = await getMockedAudit();

    await PATCH(
      makePatchRequest({ suspended: true }),
      { params: DEFAULT_PARAMS },
    );

    const emitCall = emitAuditEvent.mock.calls[0]?.[0] as {
      crossPostToAdmin?: boolean;
    };
    expect(emitCall.crossPostToAdmin).toBe(true);
  });

  it("emits exactly one audit event per request", async () => {
    const { emitAuditEvent } = await getMockedAudit();

    await PATCH(
      makePatchRequest({ suspended: true }),
      { params: DEFAULT_PARAMS },
    );

    expect(emitAuditEvent).toHaveBeenCalledTimes(1);
  });
});
