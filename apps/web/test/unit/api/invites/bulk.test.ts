import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — hoisted before the route import below.
//
// The bulk endpoint composes 5 collaborators (auth, RBAC, prisma, audit,
// notifications, email). We mock all of them so each test can drive a single
// branch through the actor-resolution + per-row processing pipeline.
// ---------------------------------------------------------------------------

vi.mock("@/lib/auth/server", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  PERMISSIONS: { ORG_EDIT: "org.edit" },
}));

vi.mock("@/lib/auth/require-org-admin", () => {
  class OrgAdminRequiredError extends Error {
    status = 403;
    constructor() {
      super("FORBIDDEN");
      this.name = "OrgAdminRequiredError";
    }
  }
  return {
    requireOrgAdmin: vi.fn(),
    OrgAdminRequiredError,
  };
});

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "corr_1" })),
}));

vi.mock("@/lib/notifications/service", () => ({
  notifyOrgAdminsMemberInvited: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/resend", () => ({
  sendUserInviteEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/sso/domain-check", () => ({
  getOrgVerifiedSsoDomains: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/crypto", () => ({
  generateInviteToken: vi.fn(() => "tok_test"),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (err: unknown) =>
    new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Error" }),
      { status: 500 },
    ),
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    organizationMember: {
      findFirst: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
    },
    userInvite: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    session: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  };
  const prisma = {
    ...tx,
    $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx)),
  };
  return { prisma, __tx: tx };
});

// Pull the route + mocks AFTER vi.mock declarations.
const { POST } = await import("@/app/api/invites/bulk/route");
const { getServerSession } = await import("@/lib/auth/server");
const { requireAdminPermission } = await import("@/lib/admin/rbac");
const { requireOrgAdmin, OrgAdminRequiredError } = await import(
  "@/lib/auth/require-org-admin"
);
const { emitAuditEvent } = await import("@/lib/audit/log");
const prismaMod = await import("@/lib/prisma");

const sessionMock = getServerSession as unknown as ReturnType<typeof vi.fn>;
const adminMock = requireAdminPermission as unknown as ReturnType<typeof vi.fn>;
const orgAdminMock = requireOrgAdmin as unknown as ReturnType<typeof vi.fn>;
const auditMock = emitAuditEvent as unknown as ReturnType<typeof vi.fn>;
const tx = (prismaMod as unknown as { __tx: Record<string, Record<string, ReturnType<typeof vi.fn>>> })
  .__tx;
const prisma = prismaMod.prisma as unknown as {
  organizationMember: Record<string, ReturnType<typeof vi.fn>>;
};

function csvFile(rows: string[][], filename = "invites.csv"): File {
  const csv = rows.map((r) => r.join(",")).join("\r\n") + "\r\n";
  return new File([csv], filename, { type: "text/csv" });
}

function postRequest(form: FormData): Request {
  return new Request("http://localhost/api/invites/bulk", {
    method: "POST",
    body: form,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  // Default: no existing member, no active invite, transactions echo back.
  tx.organizationMember.findFirst.mockResolvedValue(null);
  tx.userInvite.findFirst.mockResolvedValue(null);
  tx.userInvite.create.mockResolvedValue({
    token: "tok_test",
    email: "x@example.com",
    name: "x",
  });
  tx.userInvite.update.mockResolvedValue({
    token: "tok_test",
    email: "x@example.com",
    name: "x",
  });
  tx.organizationMember.upsert.mockResolvedValue({ id: "om_new" });
});

afterEach(() => {
  // Make sure mocks reset between tests so misbehaviour is local.
  sessionMock.mockReset();
  adminMock.mockReset();
  orgAdminMock.mockReset();
});

describe("POST /api/invites/bulk — content-type guard", () => {
  it("rejects non-multipart payloads with 400", async () => {
    sessionMock.mockResolvedValue({ user: { id: "u_1" } });
    const res = await POST(
      new Request("http://localhost/api/invites/bulk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    );
    expect(res.status).toBe(400);
  });
});

describe("POST /api/invites/bulk — actor resolution", () => {
  it("returns 401 when there is no session", async () => {
    sessionMock.mockResolvedValue(null);
    const form = new FormData();
    form.append("file", csvFile([["email"], ["a@example.com"]]));
    form.append("role", "STUDENT");
    const res = await POST(postRequest(form));
    expect(res.status).toBe(401);
  });

  it("requires organizationId for platform admin uploads", async () => {
    sessionMock.mockResolvedValue({ user: { id: "u_1", isAdmin: true } });
    const form = new FormData();
    form.append("file", csvFile([["email"], ["a@example.com"]]));
    form.append("role", "STUDENT");
    const res = await POST(postRequest(form));
    expect(res.status).toBe(400);
  });

  it("falls back to teacher path and forbids non-STUDENT roles", async () => {
    sessionMock.mockResolvedValue({
      user: { id: "u_t", isAdmin: false, organizationId: "org_1" },
    });
    orgAdminMock.mockRejectedValue(new OrgAdminRequiredError());
    prisma.organizationMember.findFirst.mockResolvedValueOnce({
      id: "om_teacher",
    }); // teacher membership
    const form = new FormData();
    form.append("file", csvFile([["email"], ["a@example.com"]]));
    form.append("role", "TEACHER"); // teacher trying to invite a teacher
    const res = await POST(postRequest(form));
    expect(res.status).toBe(403);
  });
});

describe("POST /api/invites/bulk — STUDENT IDD persistence", () => {
  it("propagates IDD truthy values into UserInvite + OrganizationMember", async () => {
    sessionMock.mockResolvedValue({ user: { id: "u_admin", isAdmin: true } });
    adminMock.mockResolvedValue({ adminId: "u_admin", role: "OWNER" });

    const form = new FormData();
    form.append(
      "file",
      csvFile([
        ["email", "firstName", "lastName", "IDD"],
        ["jamie@example.com", "Jamie", "Rivera", "yes"],
        ["sam@example.com", "Sam", "Lee", "no"],
      ]),
    );
    form.append("role", "STUDENT");
    form.append("organizationId", "org_1");

    const res = await POST(postRequest(form));
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.data.summary.sent).toBe(2);

    expect(tx.userInvite.create).toHaveBeenCalledTimes(2);
    const inviteCalls = tx.userInvite.create.mock.calls.map((c) => c[0].data);
    expect(inviteCalls[0]).toMatchObject({
      email: "jamie@example.com",
      isIDD: true,
    });
    expect(inviteCalls[1]).toMatchObject({
      email: "sam@example.com",
      isIDD: false,
    });
    const memberCalls = tx.organizationMember.upsert.mock.calls.map(
      (c) => c[0].create,
    );
    expect(memberCalls[0]).toMatchObject({ role: "STUDENT", isIDD: true });
    expect(memberCalls[1]).toMatchObject({ role: "STUDENT", isIDD: false });
  });

  it("forces isIDD to false on TEACHER role even if file carried the column", async () => {
    sessionMock.mockResolvedValue({ user: { id: "u_admin", isAdmin: true } });
    adminMock.mockResolvedValue({ adminId: "u_admin", role: "OWNER" });

    const form = new FormData();
    // Even though the file slipped in an IDD column, the TEACHER template
    // ignores it; the row would still parse but isIDD must be false.
    form.append(
      "file",
      csvFile([
        ["email", "IDD"],
        ["t@example.com", "yes"],
      ]),
    );
    form.append("role", "TEACHER");
    form.append("organizationId", "org_1");

    const res = await POST(postRequest(form));
    expect(res.status).toBe(201);
    expect(tx.userInvite.create.mock.calls[0]?.[0].data.isIDD).toBe(false);
    expect(tx.organizationMember.upsert.mock.calls[0]?.[0].create.isIDD).toBe(
      false,
    );
  });
});

describe("POST /api/invites/bulk — already-active member dedupe", () => {
  it("flips existing student's IDD (platform admin), revokes sessions, and audits MEMBER_IDD_CHANGED", async () => {
    sessionMock.mockResolvedValue({ user: { id: "u_admin", isAdmin: true } });
    adminMock.mockResolvedValue({ adminId: "u_admin", role: "OWNER" });

    tx.organizationMember.findFirst.mockResolvedValueOnce({
      id: "om_existing",
      role: "STUDENT",
      isIDD: false,
      userId: "user_exist",
    });

    const form = new FormData();
    form.append(
      "file",
      csvFile([
        ["email", "IDD"],
        ["existing@example.com", "yes"],
      ]),
    );
    form.append("role", "STUDENT");
    form.append("organizationId", "org_1");

    const res = await POST(postRequest(form));
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.data.summary.alreadyMember).toBe(1);
    expect(tx.organizationMember.update).toHaveBeenCalledWith({
      where: { id: "om_existing" },
      data: { isIDD: true },
    });
    expect(tx.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user_exist" },
    });
    // No invite created since the member is already active.
    expect(tx.userInvite.create).not.toHaveBeenCalled();

    // The IDD flip must surface as a MEMBER_IDD_CHANGED audit event,
    // separate from any MEMBER_INVITED audit (no invite was issued).
    const iddAudits = auditMock.mock.calls.filter(
      (c) => c[0]?.event === "MEMBER_IDD_CHANGED",
    );
    expect(iddAudits).toHaveLength(1);
    expect(iddAudits[0]?.[0]).toMatchObject({
      organizationId: "org_1",
      crossPostToAdmin: true,
    });
    expect(iddAudits[0]?.[0].metadata).toMatchObject({
      email: "existing@example.com",
      previous: false,
      isIDD: true,
      bulk: true,
    });
  });

  it("teacher upload does NOT mutate IDD on an existing student and surfaces a skip message", async () => {
    // Teacher path: not isAdmin, requireOrgAdmin throws, fallback to
    // teacher membership lookup. Teachers may invite students but must
    // not silently re-flag an already-active student's IDD.
    sessionMock.mockResolvedValue({
      user: { id: "u_t", isAdmin: false, organizationId: "org_1" },
    });
    orgAdminMock.mockRejectedValue(new OrgAdminRequiredError());
    prisma.organizationMember.findFirst.mockResolvedValueOnce({
      id: "om_teacher",
    }); // teacher membership lookup
    tx.organizationMember.findFirst.mockResolvedValueOnce({
      id: "om_existing",
      role: "STUDENT",
      isIDD: false,
      userId: "user_exist",
    });

    const form = new FormData();
    form.append(
      "file",
      csvFile([
        ["email", "IDD"],
        ["existing@example.com", "yes"],
      ]),
    );
    form.append("role", "STUDENT");

    const res = await POST(postRequest(form));
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(tx.organizationMember.update).not.toHaveBeenCalled();
    expect(tx.session.deleteMany).not.toHaveBeenCalled();
    const iddAudits = auditMock.mock.calls.filter(
      (c) => c[0]?.event === "MEMBER_IDD_CHANGED",
    );
    expect(iddAudits).toHaveLength(0);
    // The row outcome should explain why the IDD change didn't take.
    expect(body.data.results[0]).toMatchObject({
      status: "already_member",
    });
    expect(body.data.results[0].message).toMatch(/requires org admin/i);
  });

  it("skips quietly when an existing student already has the right IDD value", async () => {
    sessionMock.mockResolvedValue({ user: { id: "u_admin", isAdmin: true } });
    adminMock.mockResolvedValue({ adminId: "u_admin", role: "OWNER" });

    tx.organizationMember.findFirst.mockResolvedValueOnce({
      id: "om_existing",
      role: "STUDENT",
      isIDD: true,
      userId: "user_exist",
    });

    const form = new FormData();
    form.append(
      "file",
      csvFile([
        ["email", "IDD"],
        ["existing@example.com", "yes"],
      ]),
    );
    form.append("role", "STUDENT");
    form.append("organizationId", "org_1");

    const res = await POST(postRequest(form));
    expect(res.status).toBe(201);
    expect(tx.organizationMember.update).not.toHaveBeenCalled();
    expect(tx.session.deleteMany).not.toHaveBeenCalled();
  });
});

describe("POST /api/invites/bulk — audit + cross-post", () => {
  it("cross-posts each row to AdminAuditLog when actor is platform admin", async () => {
    sessionMock.mockResolvedValue({ user: { id: "u_admin", isAdmin: true } });
    adminMock.mockResolvedValue({ adminId: "u_admin", role: "OWNER" });

    const form = new FormData();
    form.append(
      "file",
      csvFile([
        ["email", "IDD"],
        ["a@example.com", "yes"],
        ["b@example.com", "no"],
      ]),
    );
    form.append("role", "STUDENT");
    form.append("organizationId", "org_1");

    await POST(postRequest(form));
    expect(auditMock).toHaveBeenCalledTimes(2);
    for (const call of auditMock.mock.calls) {
      expect(call[0]).toMatchObject({
        event: "MEMBER_INVITED",
        organizationId: "org_1",
        crossPostToAdmin: true,
      });
      expect(call[0].metadata.bulk).toBe(true);
      expect(call[0].metadata.invitedByPlatform).toBe(true);
    }
  });

  it("does NOT cross-post when actor is an org admin", async () => {
    sessionMock.mockResolvedValue({
      user: { id: "u_orgadm", isAdmin: false, organizationId: "org_1" },
    });
    orgAdminMock.mockResolvedValue({
      userId: "u_orgadm",
      organizationId: "org_1",
    });

    const form = new FormData();
    form.append("file", csvFile([["email"], ["new@example.com"]]));
    form.append("role", "STUDENT");

    await POST(postRequest(form));
    expect(auditMock).toHaveBeenCalledTimes(1);
    expect(auditMock.mock.calls[0]?.[0].crossPostToAdmin).toBe(false);
  });
});

describe("POST /api/invites/bulk — file parsing", () => {
  it("rejects when the file has no required column", async () => {
    sessionMock.mockResolvedValue({ user: { id: "u_admin", isAdmin: true } });
    adminMock.mockResolvedValue({ adminId: "u_admin", role: "OWNER" });

    const form = new FormData();
    form.append("file", csvFile([["firstName"], ["Jamie"]]));
    form.append("role", "STUDENT");
    form.append("organizationId", "org_1");
    const res = await POST(postRequest(form));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/missing required column/i);
  });
});
