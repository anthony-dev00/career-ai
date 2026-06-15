import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  PERMISSIONS: { USERS_MANAGE_SESSIONS: "users.manage_sessions" },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    session: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    // The DELETE handler uses the callback form
    // `prisma.$transaction(async tx => …)` to keep the audit-row snapshot
    // and the delete under the same lock. Pass the same prisma mock through
    // as `tx` so individual `tx.session.findMany` / `tx.session.delete`
    // calls land on the per-method vi.fn() instances and the assertions
    // below see them. The audit emit no longer happens inside the tx —
    // it's a post-commit emitAuditEvent, mocked separately.
    $transaction: vi.fn(async (work: (tx: unknown) => Promise<unknown>) =>
      work(prisma),
    ),
  };
  return { prisma };
});

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({
    correlationId: "test-correlation",
  })),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const e = err as { status?: number; message?: string };
    return new Response(JSON.stringify({ error: e.message ?? "Error" }), {
      status: e.status ?? 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

import {
  GET,
  DELETE,
} from "@/app/api/admin/users/[id]/sessions/route";

async function getRbac() {
  const mod = await import("@/lib/admin/rbac");
  return {
    requireAdminPermission: mod.requireAdminPermission as ReturnType<
      typeof vi.fn
    >,
  };
}

async function getPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    session: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

async function getAuditLog() {
  const mod = await import("@/lib/audit/log");
  return {
    emitAuditEvent: mod.emitAuditEvent as ReturnType<typeof vi.fn>,
  };
}

const OWNER_CTX = {
  adminId: "admin-1",
  role: "OWNER",
  assignedOrganizationIds: [],
};

const SESSION_ROW = {
  id: "sess-1",
  token: "long-session-token-abc12345",
  userId: "user-1",
  activeOrganizationId: "org-1",
  ipAddress: "10.0.0.1",
  userAgent: "Mozilla/5.0",
  createdAt: new Date("2026-04-01T00:00:00Z"),
  expiresAt: new Date("2026-12-01T00:00:00Z"),
};

function makeGetRequest(): [Request, { params: Promise<{ id: string }> }] {
  return [
    new Request("http://localhost/api/admin/users/user-1/sessions"),
    { params: Promise.resolve({ id: "user-1" }) },
  ];
}

function makeDeleteRequest(
  query = "",
): [Request, { params: Promise<{ id: string }> }] {
  return [
    new Request(
      `http://localhost/api/admin/users/user-1/sessions${query}`,
      { method: "DELETE" },
    ),
    { params: Promise.resolve({ id: "user-1" }) },
  ];
}

beforeEach(async () => {
  vi.clearAllMocks();
  const prisma = await getPrisma();
  // Re-install the callback-form behaviour (vi.clearAllMocks resets the
  // implementation we configured at vi.mock time). Treat the mock prisma
  // itself as the tx — every tx.* call hits the same vi.fn() instances
  // that the assertions inspect.
  prisma.$transaction.mockImplementation(
    async (work: (tx: unknown) => Promise<unknown>) => work(prisma),
  );
  const auditLog = await getAuditLog();
  auditLog.emitAuditEvent.mockResolvedValue({
    correlationId: "test-correlation",
  });
});

afterEach(() => vi.clearAllMocks());

describe("GET /api/admin/users/[id]/sessions", () => {
  it("returns 401 when caller is not authenticated", async () => {
    const { requireAdminPermission } = await getRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("UNAUTHORIZED"), { status: 401 }),
    );
    const response = await GET(...makeGetRequest());
    expect(response.status).toBe(401);
  });

  it("returns 403 when caller lacks users.manage_sessions", async () => {
    const { requireAdminPermission } = await getRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const response = await GET(...makeGetRequest());
    expect(response.status).toBe(403);
    expect(requireAdminPermission).toHaveBeenCalledWith(
      "users.manage_sessions",
    );
  });

  it("lists active sessions for the user", async () => {
    const { requireAdminPermission } = await getRbac();
    const prisma = await getPrisma();
    requireAdminPermission.mockResolvedValue(OWNER_CTX);
    prisma.session.findMany.mockResolvedValue([SESSION_ROW]);

    const response = await GET(...makeGetRequest());
    expect(response.status).toBe(200);
    const body = (await response.json()) as { sessions: unknown[] };
    expect(body.sessions).toHaveLength(1);

    const where = prisma.session.findMany.mock.calls[0]?.[0]?.where;
    expect(where?.userId).toBe("user-1");
    // Active filter: expiresAt > now
    expect(where?.expiresAt?.gt).toBeInstanceOf(Date);
  });
});

describe("DELETE /api/admin/users/[id]/sessions — single", () => {
  it("revokes a single session and emits an audit event", async () => {
    const { requireAdminPermission } = await getRbac();
    const prisma = await getPrisma();
    const { emitAuditEvent } = await getAuditLog();
    requireAdminPermission.mockResolvedValue(OWNER_CTX);
    // Pre-flight ownership check (outside the tx) plus the in-tx snapshot
    // both read from the same mock — return the session both times.
    prisma.session.findUnique.mockResolvedValue(SESSION_ROW);
    prisma.session.findMany.mockResolvedValue([SESSION_ROW]);

    const response = await DELETE(...makeDeleteRequest("?sessionId=sess-1"));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { revokedCount: number };
    expect(body.revokedCount).toBe(1);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(emitAuditEvent).toHaveBeenCalledTimes(1);

    const emitCall = emitAuditEvent.mock.calls[0]?.[0] as {
      event: string;
      actorId: string;
      targetUserId: string;
      crossPostToAdmin?: boolean;
      metadata: Record<string, unknown>;
    };
    expect(emitCall.event).toBe("TOKEN_REVOKED");
    expect(emitCall.actorId).toBe("admin-1");
    expect(emitCall.targetUserId).toBe("user-1");
    expect(emitCall.crossPostToAdmin).toBe(true);
    expect(emitCall.metadata.source).toBe("admin_revoke");
    expect(emitCall.metadata.sessionId).toBe("sess-1");
    // Token must NOT be persisted in full — only last 8 chars
    expect(emitCall.metadata.sessionTokenSuffix).toBe("abc12345");
    expect(String(emitCall.metadata.sessionTokenSuffix)).not.toContain(
      "long-session-token",
    );
  });

  it("returns 404 for a non-existent sessionId", async () => {
    const { requireAdminPermission } = await getRbac();
    const prisma = await getPrisma();
    requireAdminPermission.mockResolvedValue(OWNER_CTX);
    prisma.session.findUnique.mockResolvedValue(null);

    const response = await DELETE(
      ...makeDeleteRequest("?sessionId=does-not-exist"),
    );
    expect(response.status).toBe(404);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("returns 404 when sessionId belongs to a different user", async () => {
    const { requireAdminPermission } = await getRbac();
    const prisma = await getPrisma();
    requireAdminPermission.mockResolvedValue(OWNER_CTX);
    prisma.session.findUnique.mockResolvedValue({
      ...SESSION_ROW,
      userId: "other-user",
    });

    const response = await DELETE(...makeDeleteRequest("?sessionId=sess-1"));
    expect(response.status).toBe(404);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/admin/users/[id]/sessions — all", () => {
  it("revokes all sessions when no sessionId is provided", async () => {
    const { requireAdminPermission } = await getRbac();
    const prisma = await getPrisma();
    const { emitAuditEvent } = await getAuditLog();
    requireAdminPermission.mockResolvedValue(OWNER_CTX);
    prisma.session.findMany.mockResolvedValue([
      SESSION_ROW,
      { ...SESSION_ROW, id: "sess-2", token: "another-token-XYZ98765" },
    ]);

    const response = await DELETE(...makeDeleteRequest());
    expect(response.status).toBe(200);
    const body = (await response.json()) as { revokedCount: number };
    expect(body.revokedCount).toBe(2);

    // One emit per revoked session.
    expect(emitAuditEvent).toHaveBeenCalledTimes(2);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("returns revokedCount: 0 when user has no sessions", async () => {
    const { requireAdminPermission } = await getRbac();
    const prisma = await getPrisma();
    const { emitAuditEvent } = await getAuditLog();
    requireAdminPermission.mockResolvedValue(OWNER_CTX);
    prisma.session.findMany.mockResolvedValue([]);

    const response = await DELETE(...makeDeleteRequest());
    expect(response.status).toBe(200);
    const body = (await response.json()) as { revokedCount: number };
    expect(body.revokedCount).toBe(0);
    // The empty-set short-circuit now lives INSIDE the transaction so the
    // snapshot reflects what's deleted under the same lock. The tx is
    // entered once, observes zero rows, and returns without writing
    // anything — no audit row is emitted.
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(emitAuditEvent).not.toHaveBeenCalled();
  });

  it("returns 403 when admin lacks users.manage_sessions", async () => {
    const { requireAdminPermission } = await getRbac();
    requireAdminPermission.mockRejectedValue(
      Object.assign(new Error("FORBIDDEN"), { status: 403 }),
    );
    const response = await DELETE(...makeDeleteRequest());
    expect(response.status).toBe(403);
  });
});
