import { describe, it, expect, vi, beforeEach } from "vitest";

// The SSO-enforcement gate fires BEFORE the better-auth proxy call. These
// tests pin that ordering — the upstream fetch must NOT be invoked when
// strictest-org-wins blocks the password flow.

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const mockClearAuthCookies = vi.fn();
vi.mock("@/lib/auth", () => ({
  clearAuthCookies: (...args: unknown[]) => mockClearAuthCookies(...args),
}));

const mockFetchJwtFromSession = vi.fn();
vi.mock("@/lib/auth/better-auth-proxy", () => ({
  buildBetterAuthProxyHeaders: (
    request: Request,
    headers: Record<string, string>,
  ) => ({
    ...headers,
    origin: request.headers.get("origin") ?? new URL(request.url).origin,
  }),
  buildCookieHeader: (cookies: string[]) =>
    cookies.map((c) => c.split(";")[0]).join("; "),
  fetchJwtFromSession: (...args: unknown[]) => mockFetchJwtFromSession(...args),
  forwardSetCookies: (_upstream: Response, target: Response) => target,
  getAuthAppUrl: () => "http://localhost:4000",
  setAccessTokenCookie: (target: Response) => target,
}));

vi.mock("@/lib/auth/auth-service", () => ({
  AuthServiceUnavailableError: class extends Error {
    name = "AuthServiceUnavailableError";
  },
}));

const mockPrisma = {
  user: { findUnique: vi.fn() },
  organizationMember: { findMany: vi.fn() },
  ssoConfig: { findMany: vi.fn() },
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (_err: unknown, opts: { fallbackMessage: string }) =>
    new Response(JSON.stringify({ error: opts.fallbackMessage }), {
      status: 500,
    }),
}));

const mockAuditLog = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/auth/audit-log", () => ({
  logSsoAuditEvent: (...args: unknown[]) => mockAuditLog(...args),
}));

const mockRateLimitCheck = vi.fn();
vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: (...args: unknown[]) => mockRateLimitCheck(...args),
  }),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockRateLimitCheck.mockResolvedValue({
    allowed: true,
    remaining: 9,
    retryAfterMs: 0,
  });
  mockPrisma.user.findUnique.mockResolvedValue({ id: "user_1" });
});

function makeUpstreamSuccess() {
  const headers = new Headers({ "content-type": "application/json" });
  headers.append(
    "set-cookie",
    "better-auth.session_token=opaque; Path=/; HttpOnly",
  );
  return new Response(JSON.stringify({ user: { id: "user_1" } }), {
    status: 200,
    headers,
  });
}

describe("POST /api/auth/login — SSO enforcement", () => {
  it("rejects when org enforces SSO without password fallback", async () => {
    mockPrisma.organizationMember.findMany.mockResolvedValue([
      { organizationId: "org_1" },
    ]);
    mockPrisma.ssoConfig.findMany.mockResolvedValue([
      {
        id: "sso_1",
        provider: "GOOGLE_OIDC",
        organizationId: "org_1",
        breakGlassActiveUntil: null,
      },
    ]);

    const { POST } = await import("@/app/api/auth/login/route");
    const request = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "teacher@school.edu",
        password: "password123",
      }),
    });
    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.code).toBe("sso_required");
    expect(data.ssoConfigId).toBe("sso_1");
    expect(data.provider).toBe("GOOGLE_OIDC");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("allows login during break-glass window and logs audit event", async () => {
    mockPrisma.organizationMember.findMany.mockResolvedValue([
      { organizationId: "org_1" },
    ]);
    mockPrisma.ssoConfig.findMany.mockResolvedValue([
      {
        id: "sso_1",
        provider: "GOOGLE_OIDC",
        organizationId: "org_1",
        breakGlassActiveUntil: new Date(Date.now() + 60_000),
      },
    ]);
    mockFetch.mockResolvedValueOnce(makeUpstreamSuccess());
    mockFetchJwtFromSession.mockResolvedValueOnce("jwt_value");

    const { POST } = await import("@/app/api/auth/login/route");
    const request = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "teacher@school.edu",
        password: "password123",
      }),
    });
    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(mockAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "auth.login.break_glass_used" }),
    );
  });

  it("allows login when user has no org membership", async () => {
    mockPrisma.organizationMember.findMany.mockResolvedValue([]);
    mockFetch.mockResolvedValueOnce(makeUpstreamSuccess());
    mockFetchJwtFromSession.mockResolvedValueOnce("jwt_value");

    const { POST } = await import("@/app/api/auth/login/route");
    const request = new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "teacher@school.edu",
        password: "password123",
      }),
    });
    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
