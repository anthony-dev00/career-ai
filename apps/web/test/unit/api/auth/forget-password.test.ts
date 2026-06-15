import { describe, it, expect, vi, beforeEach } from "vitest";

const mockSendPasswordResetEmail = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/resend", () => ({
  sendPasswordResetEmail: (...args: unknown[]) => mockSendPasswordResetEmail(...args),
}));

const mockPrisma = {
  user: { findUnique: vi.fn() },
  organizationMember: { findMany: vi.fn() },
  ssoConfig: { findFirst: vi.fn() },
  passwordResetToken: {
    deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    create: vi.fn().mockResolvedValue({ id: "token_1" }),
  },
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

const { POST } = await import("@/app/api/auth/forget-password/route");

beforeEach(() => {
  vi.clearAllMocks();
  // Reset queued `mockResolvedValueOnce` values between tests so the
  // per-email rate limiter default (allowed) isn't accidentally overridden
  // by a leftover "denied" value from a previous test case.
  mockRateLimitCheck.mockReset();
  mockRateLimitCheck.mockResolvedValue({ allowed: true, remaining: 4, retryAfterMs: 0 });
});

function makeRequest(body: Record<string, unknown>) {
  return new Request("http://localhost:3000/api/auth/forget-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/forget-password", () => {
  it("returns 400 for invalid payload", async () => {
    const response = await POST(makeRequest({}));
    expect(response.status).toBe(400);
  });

  it("returns ok:true when user is not found (no leak)", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);

    const response = await POST(makeRequest({ email: "nobody@example.com" }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(mockSendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it("sends reset email when user exists and no SSO enforcement", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "user_1",
      email: "user@example.com",
      name: "Test",
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);

    const response = await POST(makeRequest({ email: "user@example.com" }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(mockSendPasswordResetEmail).toHaveBeenCalled();
  });

  it("returns 429 when per-IP rate limit is exceeded", async () => {
    mockRateLimitCheck.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterMs: 30_000,
    });

    const response = await POST(makeRequest({ email: "user@example.com" }));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("30");
    expect(mockSendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it("returns 429 when per-email cooldown is exceeded", async () => {
    // IP limiter passes first, then per-email cooldown rejects.
    mockRateLimitCheck
      .mockResolvedValueOnce({ allowed: true, remaining: 9, retryAfterMs: 0 }) // IP check
      .mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfterMs: 25_000 }); // email cooldown

    const response = await POST(makeRequest({ email: "user@example.com" }));
    const data = await response.json();

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("25");
    expect(data.error).toBe("cooldown");
    expect(data.retryAfterSec).toBe(25);
    expect(mockSendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it("silently skips email when SSO-only org (returns ok:true)", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "user_1",
      email: "user@school.edu",
      name: "Teacher",
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
    ]);
    mockPrisma.ssoConfig.findFirst.mockResolvedValueOnce({ id: "sso_1" });

    const response = await POST(makeRequest({ email: "user@school.edu" }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(mockSendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it("logs sso_blocked audit event when SSO-only org", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "user_1",
      email: "user@school.edu",
      name: "Teacher",
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
    ]);
    mockPrisma.ssoConfig.findFirst.mockResolvedValueOnce({ id: "sso_1" });

    await POST(makeRequest({ email: "user@school.edu" }));

    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "auth.password_reset.sso_blocked",
        result: "failure",
        userId: "user_1",
        organizationId: "org_1",
      }),
    );
  });

  it("sends email when break-glass is active (ssoConfig.findFirst returns null)", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "user_1",
      email: "user@school.edu",
      name: "Teacher",
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
    ]);
    // break-glass active means Prisma query filters it out -> null
    mockPrisma.ssoConfig.findFirst.mockResolvedValueOnce(null);

    const response = await POST(makeRequest({ email: "user@school.edu" }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(mockSendPasswordResetEmail).toHaveBeenCalled();
  });

  it("sends email when passwordFallback is true (ssoConfig.findFirst returns null)", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "user_1",
      email: "user@school.edu",
      name: "Teacher",
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([
      { organizationId: "org_1" },
    ]);
    // passwordFallback: true means Prisma query (which filters passwordFallback: false) returns null
    mockPrisma.ssoConfig.findFirst.mockResolvedValueOnce(null);

    const response = await POST(makeRequest({ email: "user@school.edu" }));

    expect(response.status).toBe(200);
    expect(mockSendPasswordResetEmail).toHaveBeenCalled();
  });

  it("cooldown is keyed by email (not IP), so different users don't starve each other", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: "user_1",
      email: "user@example.com",
      name: "Test",
    });
    mockPrisma.organizationMember.findMany.mockResolvedValue([]);

    await POST(makeRequest({ email: "user@example.com" }));

    expect(mockRateLimitCheck).toHaveBeenCalledWith("email:user@example.com");
  });

  it("does not send email on cooldown 429", async () => {
    // IP limiter passes, email cooldown rejects
    mockRateLimitCheck
      .mockResolvedValueOnce({ allowed: true, remaining: 9, retryAfterMs: 0 }) // IP check
      .mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfterMs: 10_000 }); // email cooldown

    await POST(makeRequest({ email: "user@example.com" }));

    expect(mockSendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it("logs password_reset.requested audit event on success", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "user_1",
      email: "user@example.com",
      name: "Test",
    });
    mockPrisma.organizationMember.findMany.mockResolvedValueOnce([]);

    await POST(makeRequest({ email: "user@example.com" }));

    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "auth.password_reset.requested",
        result: "success",
        userId: "user_1",
      }),
    );
  });
});
