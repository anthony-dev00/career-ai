import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler import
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
    adminAuditLog: {
      create: vi.fn(),
    },
    ssoDomain: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    user: {
      findUnique: vi.fn(),
    },
    userInvite: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    organizationMember: {
      findFirst: vi.fn(),
      upsert: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  return { prisma };
});

vi.mock("@/lib/resend", () => ({
  sendUserInviteEmail: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock("@/lib/notifications/service", () => ({
  notifyOrgAdminsMemberInvited: vi.fn().mockResolvedValue(undefined),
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
// Handler import — after mocks
// ---------------------------------------------------------------------------

import { POST } from "@/app/api/curriculum/manage/invite/bulk/route";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

async function getMockedAuth() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getMockedMembership() {
  const mod = await import("@/lib/curriculum/manage-membership");
  return mod.requireActiveCurriculumManageMembership as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    adminAuditLog: {
      create: ReturnType<typeof vi.fn>;
    };
    ssoDomain: {
      findMany: ReturnType<typeof vi.fn>;
    };
    user: {
      findUnique: ReturnType<typeof vi.fn>;
    };
    userInvite: {
      findFirst: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    organizationMember: {
      findFirst: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ORG_ADMIN_MEMBERSHIP = {
  membership: {
    organizationId: "org-1",
    role: "ORG_ADMIN" as const,
    userId: "user-1",
  },
};

const TEACHER_MEMBERSHIP = {
  membership: {
    organizationId: "org-1",
    role: "TEACHER" as const,
    userId: "user-2",
  },
};

function makePostRequest(body: unknown): Request {
  return new Request("http://localhost/api/curriculum/manage/invite/bulk", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// POST /api/curriculum/manage/invite/bulk
// ---------------------------------------------------------------------------

describe("POST /api/curriculum/manage/invite/bulk", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: "user-1" });

    const requireMembership = await getMockedMembership();
    requireMembership.mockResolvedValue(ORG_ADMIN_MEMBERSHIP);

    const prisma = await getMockedPrisma();
    prisma.$transaction.mockImplementation(
      async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma),
    );
    prisma.adminAuditLog.create.mockResolvedValue({ id: "audit-1" });
    // Default: no existing user account for the invited email
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.organizationMember.findFirst.mockResolvedValue(null); // not already a member
    prisma.userInvite.findFirst.mockResolvedValue(null); // no existing invite
    prisma.userInvite.create.mockImplementation(async (args: { data: { email: string; token: string } }) => ({
      id: `invite-${args.data.email}`,
      token: args.data.token,
      email: args.data.email,
      name: args.data.email.split("@")[0],
    }));
    prisma.organizationMember.upsert.mockResolvedValue({ id: "member-1" });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ─── Auth ──────────────────────────────────────────────────────────────

  it("returns 401 when user is not authenticated", async () => {
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: null });

    const response = await POST(
      makePostRequest({ invites: [{ email: "a@test.com", role: "STUDENT" }] }),
    );
    expect(response.status).toBe(401);
  });

  it("returns 403 when user is not a manage member", async () => {
    const requireMembership = await getMockedMembership();
    requireMembership.mockResolvedValue({
      response: new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }),
    });

    const response = await POST(
      makePostRequest({ invites: [{ email: "a@test.com", role: "STUDENT" }] }),
    );
    const body = await response.json();
    expect(response.status).toBe(403);
    expect(body.error).toBe("Forbidden");
  });

  // ─── Validation ────────────────────────────────────────────────────────

  it("returns 400 for empty invites array", async () => {
    const response = await POST(makePostRequest({ invites: [] }));
    expect(response.status).toBe(400);
  });

  it("returns 400 for invalid email", async () => {
    const response = await POST(
      makePostRequest({ invites: [{ email: "not-an-email", role: "STUDENT" }] }),
    );
    expect(response.status).toBe(400);
  });

  // ─── ORG_ADMIN — can invite all roles ──────────────────────────────────

  it("ORG_ADMIN can invite STUDENT, TEACHER, and ORG_ADMIN", async () => {
    const response = await POST(
      makePostRequest({
        invites: [
          { email: "student@test.com", role: "STUDENT" },
          { email: "teacher@test.com", role: "TEACHER" },
          { email: "admin@test.com", role: "ORG_ADMIN" },
        ],
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.data.summary.sent).toBe(3);
    expect(body.data.summary.forbidden).toBe(0);
  });

  // ─── TEACHER — restricted to STUDENT only ──────────────────────────────

  it("TEACHER can invite STUDENT", async () => {
    const requireMembership = await getMockedMembership();
    requireMembership.mockResolvedValue(TEACHER_MEMBERSHIP);

    const response = await POST(
      makePostRequest({
        invites: [{ email: "student@test.com", role: "STUDENT" }],
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.data.summary.sent).toBe(1);
  });

  it("TEACHER cannot invite TEACHER — returns forbidden per entry", async () => {
    const requireMembership = await getMockedMembership();
    requireMembership.mockResolvedValue(TEACHER_MEMBERSHIP);

    const response = await POST(
      makePostRequest({
        invites: [{ email: "another-teacher@test.com", role: "TEACHER" }],
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.data.summary.sent).toBe(0);
    expect(body.data.summary.forbidden).toBe(1);
    expect(body.data.results[0].status).toBe("forbidden");
  });

  it("TEACHER cannot invite ORG_ADMIN — returns forbidden per entry", async () => {
    const requireMembership = await getMockedMembership();
    requireMembership.mockResolvedValue(TEACHER_MEMBERSHIP);

    const response = await POST(
      makePostRequest({
        invites: [{ email: "admin@test.com", role: "ORG_ADMIN" }],
      }),
    );
    const body = await response.json();

    expect(body.data.summary.forbidden).toBe(1);
    expect(body.data.results[0].status).toBe("forbidden");
  });

  // ─── Mixed results ─────────────────────────────────────────────────────

  it("returns mixed results for already_exists and new invites", async () => {
    const prisma = await getMockedPrisma();
    // First email: already a member
    prisma.organizationMember.findFirst
      .mockResolvedValueOnce({ id: "existing-member" })
      .mockResolvedValueOnce(null);

    const response = await POST(
      makePostRequest({
        invites: [
          { email: "exists@test.com", role: "STUDENT" },
          { email: "new@test.com", role: "STUDENT" },
        ],
      }),
    );
    const body = await response.json();

    expect(body.data.summary.sent).toBe(1);
    expect(body.data.summary.alreadyExists).toBe(1);
    expect(body.data.results[0].status).toBe("already_exists");
    expect(body.data.results[1].status).toBe("sent");
  });

  it("TEACHER mixed: allowed STUDENT invite + forbidden TEACHER invite", async () => {
    const requireMembership = await getMockedMembership();
    requireMembership.mockResolvedValue(TEACHER_MEMBERSHIP);

    const response = await POST(
      makePostRequest({
        invites: [
          { email: "student@test.com", role: "STUDENT" },
          { email: "teacher@test.com", role: "TEACHER" },
        ],
      }),
    );
    const body = await response.json();

    expect(body.data.summary.sent).toBe(1);
    expect(body.data.summary.forbidden).toBe(1);
    expect(body.data.results[0].status).toBe("sent");
    expect(body.data.results[1].status).toBe("forbidden");
  });

  // ─── IDD persistence ─────────────────────────────────────────────────

  describe("isIDD field handling", () => {
    it("persists isIDD on UserInvite + OrganizationMember when role=STUDENT", async () => {
      const prisma = await getMockedPrisma();
      await POST(
        makePostRequest({
          invites: [
            { email: "idd@test.com", role: "STUDENT", isIDD: true },
            { email: "noidd@test.com", role: "STUDENT", isIDD: false },
          ],
        }),
      );
      const inviteCalls = prisma.userInvite.create.mock.calls.map(
        (c) => c[0].data,
      );
      expect(inviteCalls[0]).toMatchObject({
        email: "idd@test.com",
        isIDD: true,
      });
      expect(inviteCalls[1]).toMatchObject({
        email: "noidd@test.com",
        isIDD: false,
      });
      const upsertCalls = prisma.organizationMember.upsert.mock.calls.map(
        (c) => c[0],
      );
      expect(upsertCalls[0].create).toMatchObject({ role: "STUDENT", isIDD: true });
      expect(upsertCalls[1].create).toMatchObject({ role: "STUDENT", isIDD: false });
    });

    it("forces isIDD=false on TEACHER even if the body claims true", async () => {
      const prisma = await getMockedPrisma();
      await POST(
        makePostRequest({
          invites: [{ email: "t@test.com", role: "TEACHER", isIDD: true }],
        }),
      );
      expect(prisma.userInvite.create.mock.calls[0]?.[0].data.isIDD).toBe(false);
      expect(prisma.organizationMember.upsert.mock.calls[0]?.[0].create.isIDD).toBe(
        false,
      );
    });

    it("defaults isIDD to false when the field is omitted (legacy callers)", async () => {
      const prisma = await getMockedPrisma();
      await POST(
        makePostRequest({
          invites: [{ email: "legacy@test.com", role: "STUDENT" }],
        }),
      );
      expect(prisma.userInvite.create.mock.calls[0]?.[0].data.isIDD).toBe(false);
      expect(prisma.organizationMember.upsert.mock.calls[0]?.[0].create.isIDD).toBe(
        false,
      );
    });

    it("rejects non-boolean isIDD values with 400 (zod schema guard)", async () => {
      const response = await POST(
        makePostRequest({
          invites: [{ email: "bad@test.com", role: "STUDENT", isIDD: "yes" }],
        }),
      );
      expect(response.status).toBe(400);
    });
  });
});
