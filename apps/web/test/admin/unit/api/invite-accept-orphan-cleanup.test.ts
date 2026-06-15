/**
 * Unit tests for `/api/admin/invite/accept` — orphan-cleanup matrix.
 *
 * Mirrors the matrix in `signup.test.ts` for the admin invite-accept route,
 * exercising the post-signup failure paths the I2 fix introduced:
 *
 *   - Mock signup → mint failure: signOutSilently called, NO user.delete
 *     (the invite is already redeemed and the User promoted; deleting them
 *     would lose the audit trail — see route comment near line 234).
 *   - Mock signup → promote DB error (non-P2002): signOutSilently called,
 *     user.delete called, response is 5xx.
 *   - Mock signup → P2002: signOutSilently called, user.delete NOT called
 *     (concurrent invite-accept beat us; the User is left as a regular
 *     non-admin user), response is 409.
 *
 * The previous dispatch admitted the brittle mock issue at the integration
 * tier; this file uses module-level mocks so the orphan-cleanup behavior
 * is tested deterministically.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
}));

vi.mock("@/lib/auth", () => ({
  clearAuthCookies: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    user: { update: vi.fn() },
    userInvite: { update: vi.fn() },
    adminAuditLog: { create: vi.fn() },
  };
  const prisma = {
    user: {
      findUnique: vi.fn(),
      delete: vi.fn().mockResolvedValue({}),
    },
    userInvite: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) => {
      return cb(tx);
    }),
    __tx: tx,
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

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: () => Promise.resolve({ allowed: true, remaining: 9, retryAfterMs: 0 }),
  }),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/auth/auth-service", () => ({
  AuthServiceUnavailableError: class extends Error {
    constructor() {
      super("auth service unavailable");
      this.name = "AuthServiceUnavailableError";
    }
  },
}));

const mockFetchJwt = vi.fn();
const mockSignOutSilently = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/auth/better-auth-proxy", () => ({
  getAuthAppUrl: () => "http://auth.test",
  buildBetterAuthProxyHeaders: () => new Headers({ "content-type": "application/json" }),
  buildCookieHeader: () => "better-auth.session_token=stubbed",
  fetchJwtFromSession: (...args: unknown[]) => mockFetchJwt(...args),
  forwardSetCookies: (_u: unknown, t: Response) => t,
  setAccessTokenCookie: (t: Response) => t,
  signOutSilently: (...args: unknown[]) => mockSignOutSilently(...args),
}));

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

import { NextRequest } from "next/server";

import { POST } from "@/app/api/admin/invite/accept/route";

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
    userInvite: {
      findUnique: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
    __tx: {
      user: { update: ReturnType<typeof vi.fn> };
      userInvite: { update: ReturnType<typeof vi.fn> };
      adminAuditLog: { create: ReturnType<typeof vi.fn> };
    };
  };
}

function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/admin/invite/accept", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const VALID_TOKEN = "a".repeat(64);

function mockSignUpOk(): void {
  const headers = new Headers({ "content-type": "application/json" });
  headers.append(
    "set-cookie",
    "better-auth.session_token=stubbed; Path=/; HttpOnly",
  );
  mockFetch.mockResolvedValueOnce({
    ok: true,
    status: 200,
    headers,
    text: async () => "{}",
  });
}

describe("[I2] POST /api/admin/invite/accept — orphan cleanup matrix", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mockFetchJwt.mockResolvedValue("rs256.jwt.placeholder");
    mockSignOutSilently.mockResolvedValue(undefined);

    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue({
      id: "invite_1",
      email: "newadmin@example.com",
      name: "New Admin",
      adminRole: "ADMIN",
      expiresAt: new Date(Date.now() + 86_400_000),
      redeemedAt: null,
      revokedAt: null,
    });
    // First user.findUnique = pre-existing user check (none),
    // Second = post-signup re-fetch (the new user).
    prisma.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "user_new" });
    prisma.user.delete.mockResolvedValue({ id: "user_new" });
    prisma.__tx.user.update.mockResolvedValue({ id: "user_new" });
    prisma.__tx.userInvite.update.mockResolvedValue({ id: "invite_1" });
    prisma.__tx.adminAuditLog.create.mockResolvedValue({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("[I2-A] User-not-found post-signup → signOutSilently + 503, no orphan-delete attempted", async () => {
    // Reset the second findUnique to also return null, simulating the case
    // where better-auth said "ok" but the User row isn't visible to our DB
    // session yet (replication lag or actual half-up auth tier).
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockReset();
    prisma.user.findUnique
      .mockResolvedValueOnce(null) // pre-existing check: clean
      .mockResolvedValueOnce(null); // post-signup re-fetch: row not found
    mockSignUpOk();

    const res = await POST(
      makeRequest({ token: VALID_TOKEN, password: "Password1" }),
    );

    expect(res.status).toBe(503);
    expect(mockSignOutSilently).toHaveBeenCalledTimes(1);
    // user.delete is NOT called here — we never had a userId to delete.
    expect(prisma.user.delete).not.toHaveBeenCalled();
    // JWT mint should not even be attempted.
    expect(mockFetchJwt).not.toHaveBeenCalled();
  });

  it("[I2-B] non-P2002 promote failure → signOutSilently + user.delete + 5xx", async () => {
    const prisma = await getMockedPrisma();
    mockSignUpOk();
    // Make the inner $transaction throw a generic DB error.
    prisma.$transaction.mockImplementationOnce(async () => {
      throw new Error("connection terminated");
    });

    const res = await POST(
      makeRequest({ token: VALID_TOKEN, password: "Password1" }),
    );

    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(res.status).toBeLessThan(600);
    expect(mockSignOutSilently).toHaveBeenCalledTimes(1);
    // Orphan cleanup deletes the User row created by better-auth.
    expect(prisma.user.delete).toHaveBeenCalledWith({
      where: { id: "user_new" },
    });
    // JWT not minted.
    expect(mockFetchJwt).not.toHaveBeenCalled();
  });

  it("[I2-C] P2002 promote failure → signOutSilently + 409, NO user.delete (User stays as regular)", async () => {
    const prisma = await getMockedPrisma();
    mockSignUpOk();
    prisma.$transaction.mockImplementationOnce(async () => {
      throw Object.assign(new Error("Unique constraint failed"), {
        code: "P2002",
        meta: { target: ["users_admin_role_owner_unique"] },
      });
    });

    const res = await POST(
      makeRequest({ token: VALID_TOKEN, password: "Password1" }),
    );

    expect(res.status).toBe(409);
    expect(mockSignOutSilently).toHaveBeenCalledTimes(1);
    // Critical: P2002 leaves the User row alone — they're a normal
    // non-admin user, deleting them would surprise the email-already-taken
    // semantics on retry.
    expect(prisma.user.delete).not.toHaveBeenCalled();
  });

  it("[I2-D] JWT-mint failure post-redeem → signOutSilently + 503, NO user.delete (audit trail preserved)", async () => {
    // After the transaction succeeds, the invite is redeemed and the User
    // is promoted. JWT mint failing at this point should NOT delete the
    // User — that would orphan the audit log row and require a manual
    // re-invite. The route revokes the upstream session only.
    mockFetchJwt.mockResolvedValueOnce(null);
    mockSignUpOk();

    const res = await POST(
      makeRequest({ token: VALID_TOKEN, password: "Password1" }),
    );

    expect(res.status).toBe(503);
    expect(mockSignOutSilently).toHaveBeenCalledTimes(1);
    const prisma = await getMockedPrisma();
    // Critical contract: don't delete a successfully-promoted admin
    // because the JWT mint had a transient failure.
    expect(prisma.user.delete).not.toHaveBeenCalled();
  });

  it("[I2-E] happy path: no signOut, no delete, JWT minted, response 200", async () => {
    mockSignUpOk();
    const res = await POST(
      makeRequest({ token: VALID_TOKEN, password: "Password1" }),
    );

    expect(res.status).toBe(200);
    expect(mockSignOutSilently).not.toHaveBeenCalled();
    const prisma = await getMockedPrisma();
    expect(prisma.user.delete).not.toHaveBeenCalled();
    expect(mockFetchJwt).toHaveBeenCalled();
    // Transaction ran and audit emit fired post-commit.
    const auditMod = await import("@/lib/audit/log");
    const emitAdminAuditEvent = auditMod.emitAdminAuditEvent as ReturnType<
      typeof vi.fn
    >;
    expect(emitAdminAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "ADMIN_INVITE_ACCEPTED",
        actorId: "user_new",
      }),
    );
  });

  it("[I2-F] upstream sign-up returns 422: route does NOT touch User table or call signOut (no User created yet)", async () => {
    // 422 from /sign-up/email means better-auth never created a User. The
    // orphan-cleanup paths only fire AFTER a successful sign-up. This guard
    // ensures we don't accidentally call user.delete on a row that doesn't
    // exist (would throw a P2025 noise error in the logs).
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 422,
      headers: new Headers(),
      text: async () => JSON.stringify({ message: "Password too weak" }),
    });

    const res = await POST(
      makeRequest({ token: VALID_TOKEN, password: "Password1" }),
    );

    expect(res.status).toBe(422);
    expect(mockSignOutSilently).not.toHaveBeenCalled();
    const prisma = await getMockedPrisma();
    expect(prisma.user.delete).not.toHaveBeenCalled();
  });
});
