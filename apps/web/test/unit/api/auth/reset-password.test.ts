import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@better-auth/utils/password", () => ({
  hashPassword: (pw: string) => Promise.resolve(`hashed_${pw}`),
}));

const mockPrisma = {
  passwordResetToken: {
    findUnique: vi.fn(),
    delete: vi.fn().mockResolvedValue(undefined),
    deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
  },
  organizationMember: { findMany: vi.fn() },
  ssoConfig: { findFirst: vi.fn() },
  account: {
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  },
  $transaction: vi.fn(async (cb: (tx: unknown) => unknown) => {
    if (typeof cb === "function") {
      return cb(mockPrisma);
    }
    return cb;
  }),
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (_err: unknown, opts: { fallbackMessage: string }) =>
    new Response(JSON.stringify({ error: opts.fallbackMessage }), { status: 500 }),
}));

const mockRateLimitCheck = vi.fn();
vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: (...args: unknown[]) => mockRateLimitCheck(...args),
  }),
  getClientIp: () => "127.0.0.1",
}));

const mockLogAudit = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/auth/audit-log", () => ({
  logSsoAuditEvent: (...args: unknown[]) => mockLogAudit(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

const { POST } = await import("@/app/api/auth/reset-password/route");

beforeEach(() => {
  vi.clearAllMocks();
  mockRateLimitCheck.mockResolvedValue({ allowed: true, remaining: 9, retryAfterMs: 0 });
  // Default: $transaction runs its callback against the mocked prisma. Tests
  // that need to exercise the rollback path can override before the call.
  mockPrisma.$transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => {
    if (typeof cb === "function") {
      return cb(mockPrisma);
    }
    return cb;
  });
  // Default: credential account row exists and the password update succeeds.
  mockPrisma.account.updateMany.mockResolvedValue({ count: 1 });
});

function makeRequest(body: Record<string, unknown>) {
  return new Request("http://localhost:3000/api/auth/reset-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/reset-password", () => {
  it("returns 400 for invalid payload", async () => {
    const response = await POST(makeRequest({}));
    expect(response.status).toBe(400);
  });

  it("returns 400 for invalid token", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce(null);

    const response = await POST(makeRequest({ id: "bad_token", password: "newpassword123" }));
    expect(response.status).toBe(400);
  });

  it("returns 400 for expired token", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_1",
      userId: "user_1",
      expiresAt: new Date(Date.now() - 1000),
    });

    const response = await POST(makeRequest({ id: "token_1", password: "newpassword123" }));
    expect(response.status).toBe(400);
  });

  it("returns 429 when rate limit is exceeded", async () => {
    mockRateLimitCheck.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterMs: 20_000,
    });

    const response = await POST(makeRequest({ id: "token_1", password: "newpassword123" }));

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("20");
  });

  it("returns 403 when SSO-only org blocks password reset", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_1",
      userId: "user_1",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
    ]);
    mockPrisma.ssoConfig.findFirst.mockResolvedValueOnce({ id: "sso_1", organizationId: "org_1" });

    const response = await POST(makeRequest({ id: "token_1", password: "newpassword123" }));
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.code).toBe("sso_required");
    expect(data.message).toContain("single sign-on");
  });

  it("logs sso_blocked audit event when SSO-only org blocks reset", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_1",
      userId: "user_1",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
    ]);
    mockPrisma.ssoConfig.findFirst.mockResolvedValueOnce({ id: "sso_1", organizationId: "org_1" });

    await POST(makeRequest({ id: "token_1", password: "newpassword123" }));

    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "auth.password_reset.sso_blocked",
        result: "failure",
        userId: "user_1",
        organizationId: "org_1",
      }),
    );
  });

  it("allows password reset when break-glass is active", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_1",
      userId: "user_1",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
    ]);
    // break-glass active -> Prisma query returns null
    mockPrisma.ssoConfig.findFirst.mockResolvedValueOnce(null);
    // $transaction is set to invoke its callback by default in beforeEach

    const response = await POST(makeRequest({ id: "token_1", password: "newpassword123" }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
  });

  it("allows password reset when passwordFallback is true", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_1",
      userId: "user_1",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
    ]);
    // passwordFallback: true -> Prisma query returns null
    mockPrisma.ssoConfig.findFirst.mockResolvedValueOnce(null);
    // $transaction is set to invoke its callback by default in beforeEach

    const response = await POST(makeRequest({ id: "token_1", password: "newpassword123" }));

    expect(response.status).toBe(200);
  });

  it("allows password reset when no SSO config", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_1",
      userId: "user_1",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);
    // $transaction is set to invoke its callback by default in beforeEach

    const response = await POST(makeRequest({ id: "token_1", password: "newpassword123" }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
  });

  it("logs password_reset.completed audit event on success", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_1",
      userId: "user_1",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);
    // $transaction is set to invoke its callback by default in beforeEach

    await POST(makeRequest({ id: "token_1", password: "newpassword123" }));

    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "auth.password_reset.completed",
        result: "success",
        userId: "user_1",
      }),
    );
  });

  it("resolves new-format token via tokenHash (first lookup)", async () => {
    // First findUnique (by tokenHash) returns the record — second is never called
    const validToken = { id: "token_new", userId: "user_1", expiresAt: new Date(Date.now() + 86_400_000) };
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce(validToken);
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);
    // $transaction is set to invoke its callback by default in beforeEach

    const response = await POST(makeRequest({ id: "new_crypto_token_base64url", password: "newpassword123" }));
    expect(response.status).toBe(200);

    // Verify findUnique was called with tokenHash (SHA-256 of the input)
    const firstCall = mockPrisma.passwordResetToken.findUnique.mock.calls[0];
    expect(firstCall[0].where).toHaveProperty("tokenHash");
    // Should only need one findUnique call when hash path succeeds
    expect(mockPrisma.passwordResetToken.findUnique).toHaveBeenCalledTimes(1);
  });

  it("falls back to legacy cuid lookup when tokenHash not found", async () => {
    // First findUnique (by tokenHash) returns null
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce(null);
    // Second findUnique (by id) returns the record
    const legacyToken = { id: "clg123legacy", userId: "user_1", expiresAt: new Date(Date.now() + 86_400_000) };
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce(legacyToken);
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);
    // $transaction is set to invoke its callback by default in beforeEach

    const response = await POST(makeRequest({ id: "clg123legacy", password: "newpassword123" }));
    expect(response.status).toBe(200);

    // Two findUnique calls: first by tokenHash (miss), then by id (hit)
    expect(mockPrisma.passwordResetToken.findUnique).toHaveBeenCalledTimes(2);
    const secondCall = mockPrisma.passwordResetToken.findUnique.mock.calls[1];
    expect(secondCall[0].where).toHaveProperty("id", "clg123legacy");
  });

  it("writes the new password to Account.password (better-auth credential row)", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_1",
      userId: "user_1",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);

    const response = await POST(makeRequest({ id: "token_1", password: "newpassword123" }));
    expect(response.status).toBe(200);

    // The route must update Account.password keyed on (providerId="credential",
    // accountId=userId), not the legacy User.passwordHash column.
    expect(mockPrisma.account.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          providerId: "credential",
          accountId: "user_1",
          userId: "user_1",
        }),
        data: expect.objectContaining({
          password: expect.stringMatching(/^hashed_/),
        }),
      }),
    );
  });

  it("returns 403 when the user has no credential account row (SSO-only)", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_1",
      userId: "user_sso_only",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);
    // Simulate "no credential account row" by returning count: 0.
    mockPrisma.account.updateMany.mockResolvedValueOnce({ count: 0 });

    const response = await POST(makeRequest({ id: "token_1", password: "newpassword123" }));
    const data = await response.json();
    expect(response.status).toBe(403);
    expect(data.code).toBe("no_credential_account");
  });

  it("returns 400 when both tokenHash and legacy lookups fail", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce(null);
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce(null);

    const response = await POST(makeRequest({ id: "totally_invalid", password: "newpassword123" }));
    expect(response.status).toBe(400);
    expect(mockPrisma.passwordResetToken.findUnique).toHaveBeenCalledTimes(2);
  });

  // ────────────────────────────────────────────────────────────────────
  // C1 — exhaustive edge-case coverage for the reset-password fix
  // ────────────────────────────────────────────────────────────────────

  it("[C1] does NOT write to the dead User.passwordHash column", async () => {
    // Regression guard: the fix moved password storage from User.passwordHash
    // to Account.password (better-auth credential row). If anyone re-introduces
    // a User.update({ data: { passwordHash } }) the test below would fire.
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_dead_col",
      userId: "user_dc",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);

    const response = await POST(
      makeRequest({ id: "token_dead_col", password: "newpassword123" }),
    );
    expect(response.status).toBe(200);

    // We never expose a `user.update` mock — if the route ever calls it the
    // test crashes. Make the assertion explicit so the intent stays documented.
    expect(
      (mockPrisma as unknown as { user?: { update?: unknown } }).user?.update,
    ).toBeUndefined();

    // Account.updateMany must be the only mutation surface (besides the
    // passwordResetToken cleanup).
    expect(mockPrisma.account.updateMany).toHaveBeenCalledTimes(1);
  });

  it("[C1] consumes the token on successful reset (token reuse → 400 next time)", async () => {
    // First successful reset: token is found, user updated, deleteMany clears
    // it. Subsequent re-submissions of the same token must fail with 400 —
    // the cleanup is part of the same $transaction so any reuse hits the
    // post-deletion lookup miss.
    const validToken = {
      id: "token_reuse_1",
      userId: "user_r",
      expiresAt: new Date(Date.now() + 86_400_000),
    };
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce(validToken);
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);

    const first = await POST(
      makeRequest({ id: "token_reuse_value", password: "newpassword123" }),
    );
    expect(first.status).toBe(200);
    expect(mockPrisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user_r" },
    });

    // Second attempt: tokenHash + legacy lookups both miss because deleteMany
    // wiped the row.
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce(null);
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce(null);

    const second = await POST(
      makeRequest({ id: "token_reuse_value", password: "newpassword123" }),
    );
    expect(second.status).toBe(400);
  });

  it("[C1] expired token: deletes the row so the cleanup is observable", async () => {
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_old",
      userId: "user_old",
      expiresAt: new Date(Date.now() - 60_000),
    });

    const response = await POST(
      makeRequest({ id: "token_old", password: "newpassword123" }),
    );
    expect(response.status).toBe(400);
    // Expired tokens should be reaped on hit so they don't accumulate.
    expect(mockPrisma.passwordResetToken.delete).toHaveBeenCalledWith({
      where: { id: "token_old" },
    });
  });

  it("[C1] rejects passwords missing a digit (policy: must contain a number)", async () => {
    const response = await POST(
      makeRequest({ id: "any_token", password: "alllettersnodigit" }),
    );
    expect(response.status).toBe(400);
    // Token lookup must NOT fire — validation fails before the DB hit.
    expect(mockPrisma.passwordResetToken.findUnique).not.toHaveBeenCalled();
  });

  it("[C1] rejects passwords missing a letter (policy: must contain a letter)", async () => {
    const response = await POST(
      makeRequest({ id: "any_token", password: "1234567890" }),
    );
    expect(response.status).toBe(400);
    expect(mockPrisma.passwordResetToken.findUnique).not.toHaveBeenCalled();
  });

  it("[C1] rejects passwords shorter than 8 characters", async () => {
    const response = await POST(
      makeRequest({ id: "any_token", password: "ab12" }),
    );
    expect(response.status).toBe(400);
    expect(mockPrisma.passwordResetToken.findUnique).not.toHaveBeenCalled();
  });

  it("[C1] rejects passwords longer than 128 characters", async () => {
    const tooLong = "a".repeat(127) + "1z"; // 129 chars
    const response = await POST(
      makeRequest({ id: "any_token", password: tooLong }),
    );
    expect(response.status).toBe(400);
    expect(mockPrisma.passwordResetToken.findUnique).not.toHaveBeenCalled();
  });

  it("[C1] empty new password fails validation (zod min(8))", async () => {
    const response = await POST(
      makeRequest({ id: "any_token", password: "" }),
    );
    expect(response.status).toBe(400);
    expect(mockPrisma.passwordResetToken.findUnique).not.toHaveBeenCalled();
  });

  it("[C1] hash format compatibility: stored value comes from @better-auth/utils/password", async () => {
    // The mock at the top of the file simulates better-auth's hashPassword
    // by prepending `hashed_`. Verifying the route routes through that
    // helper (and not, e.g., bcrypt) is the regression guard against
    // accidentally reverting to a legacy hash format the auth service
    // can't verify.
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_fmt",
      userId: "user_fmt",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);

    await POST(makeRequest({ id: "token_fmt", password: "newpassword123" }));

    // updateMany is called with `data.password` produced by hashPassword().
    const call = mockPrisma.account.updateMany.mock.calls[0]?.[0] as {
      data: { password: string };
    };
    expect(call.data.password).toBe("hashed_newpassword123");
    // Crucially, NOT the raw plaintext.
    expect(call.data.password).not.toBe("newpassword123");
  });

  it("[C1] concurrent reset attempts: only ONE updateMany succeeds", async () => {
    // Simulate 5 simultaneous POSTs of the same token. The route reads the
    // token, then runs the update + cleanup inside a $transaction. With a
    // real DB, the second-through-fifth callers would either find no token
    // (already-deleted by the first) or the updateMany would return
    // count: 0. Either path returns a 4xx, never two 200s.
    mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
      id: "token_conc",
      userId: "user_conc",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.organizationMember.findMany.mockResolvedValue([]);

    // First call wins; the rest see updateMany return 0 (no credential row
    // because deleteMany inside the leader's tx wiped userId-scoped state).
    let firstCall = true;
    mockPrisma.account.updateMany.mockImplementation(async () => {
      if (firstCall) {
        firstCall = false;
        return { count: 1 };
      }
      return { count: 0 };
    });

    const results = await Promise.all(
      Array.from({ length: 5 }).map(() =>
        POST(makeRequest({ id: "token_conc", password: "newpassword123" })),
      ),
    );

    const successes = results.filter((r) => r.status === 200);
    const failures = results.filter((r) => r.status >= 400);
    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(4);
    // The losers all surface the no-credential-account error (403) — that's
    // the contract for "Account.updateMany returned 0".
    for (const r of failures) {
      expect([400, 403]).toContain(r.status);
    }
  });

  it("[C1] no-credential-account is a CLEAR 403 with code, not a generic 500", async () => {
    // Regression guard: previously this surfaced as a 500 because the route
    // re-threw NoCredentialAccountError without converting. The fix wraps it
    // in a 403 with code="no_credential_account" so the client can show a
    // tailored message.
    mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: "token_no_cred",
      userId: "user_sso",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);
    mockPrisma.account.updateMany.mockResolvedValueOnce({ count: 0 });

    const response = await POST(
      makeRequest({ id: "token_no_cred", password: "newpassword123" }),
    );
    const data = await response.json();

    expect(response.status).toBe(403);
    // 500 with no body would be a regression — assert the contract explicitly.
    expect(response.status).not.toBe(500);
    expect(data.code).toBe("no_credential_account");
    expect(data.message).toMatch(/administrator|password access/i);
  });
});
