import { describe, it, expect, vi, beforeEach } from "vitest";

// /api/auth/login proxies to better-auth's /api/auth/sign-in/email and
// mints a JWT via /api/auth/token. Tests stub fetch + helpers.

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const mockClearAuthCookies = vi.fn();
vi.mock("@/lib/auth", () => ({
  clearAuthCookies: (...args: unknown[]) => mockClearAuthCookies(...args),
}));

const mockFetchJwtFromSession = vi.fn();
const mockSetAccessTokenCookie = vi.fn((res: Response) => res);
const mockForwardSetCookies = vi.fn(
  (_upstream: Response, target: Response) => target,
);
const mockSignOutSilently = vi.fn().mockResolvedValue(undefined);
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
  forwardSetCookies: (...args: unknown[]) =>
    mockForwardSetCookies(...(args as [Response, Response])),
  getAuthAppUrl: () => "http://localhost:4000",
  setAccessTokenCookie: (...args: unknown[]) =>
    mockSetAccessTokenCookie(...(args as [Response])),
  signOutSilently: (...args: unknown[]) => mockSignOutSilently(...args),
}));

vi.mock("@/lib/auth/auth-service", () => ({
  AuthServiceUnavailableError: class extends Error {
    name = "AuthServiceUnavailableError";
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: vi.fn().mockResolvedValue({ id: "user_1" }),
    },
    organizationMember: {
      findMany: vi.fn().mockResolvedValue([{ organizationId: "org_1" }]),
    },
    ssoConfig: {
      findMany: vi.fn().mockResolvedValue([]),
    },
  },
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (_err: unknown, opts: { fallbackMessage: string }) =>
    new Response(JSON.stringify({ error: opts.fallbackMessage }), {
      status: 500,
    }),
}));

vi.mock("@/lib/auth/audit-log", () => ({
  logSsoAuditEvent: vi.fn().mockResolvedValue(undefined),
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

const { POST } = await import("@/app/api/auth/login/route");

beforeEach(() => {
  vi.clearAllMocks();
  mockRateLimitCheck.mockResolvedValue({
    allowed: true,
    remaining: 9,
    retryAfterMs: 0,
  });
});

function makeUpstreamResponse(
  status: number,
  body: Record<string, unknown> = {},
  setCookies: string[] = [],
): Response {
  const headers = new Headers({ "content-type": "application/json" });
  for (const c of setCookies) headers.append("set-cookie", c);
  return new Response(JSON.stringify(body), { status, headers });
}

function makeRequest(payload: Record<string, unknown>) {
  return new Request("http://localhost:3000/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: { "content-type": "application/json" },
  });
}

describe("POST /api/auth/login (better-auth proxy)", () => {
  it("forwards credentials, mints JWT, sets access_token cookie", async () => {
    mockFetch.mockResolvedValueOnce(
      makeUpstreamResponse(200, { user: { id: "user_1" } }, [
        "better-auth.session_token=opaque_value; Path=/; HttpOnly",
      ]),
    );
    mockFetchJwtFromSession.mockResolvedValueOnce("rs256_jwt_value");

    const response = await POST(
      makeRequest({ email: "test@example.com", password: "password123" }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true });
    // sign-in proxy hit
    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/auth/sign-in/email",
      expect.objectContaining({ method: "POST" }),
    );
    // JWT mint hit (via helper)
    expect(mockFetchJwtFromSession).toHaveBeenCalledWith(
      expect.stringContaining("better-auth.session_token=opaque_value"),
    );
    // access_token cookie set
    expect(mockSetAccessTokenCookie).toHaveBeenCalled();
    // session cookie forwarded
    expect(mockForwardSetCookies).toHaveBeenCalled();
  });

  it("returns 401 when better-auth rejects credentials", async () => {
    mockFetch.mockResolvedValueOnce(
      makeUpstreamResponse(401, { message: "Invalid credentials" }),
    );

    const response = await POST(
      makeRequest({ email: "test@example.com", password: "wrong-password" }),
    );

    expect(response.status).toBe(401);
    expect(mockClearAuthCookies).toHaveBeenCalledWith("user");
    expect(mockFetchJwtFromSession).not.toHaveBeenCalled();
  });

  it("returns 429 when rate limit is exceeded", async () => {
    mockRateLimitCheck.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterMs: 30_000,
    });

    const response = await POST(
      makeRequest({ email: "test@example.com", password: "password123" }),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("30");
  });

  it("returns 503 when JWT mint fails after upstream success", async () => {
    mockFetch.mockResolvedValueOnce(
      makeUpstreamResponse(200, { user: { id: "user_1" } }, [
        "better-auth.session_token=opaque; Path=/",
      ]),
    );
    mockFetchJwtFromSession.mockResolvedValueOnce(null);

    const response = await POST(
      makeRequest({ email: "test@example.com", password: "password123" }),
    );

    expect(response.status).toBe(503);
    expect(mockClearAuthCookies).toHaveBeenCalledWith("user");
  });

  it("revokes upstream session when JWT mint fails post-success (no orphan)", async () => {
    // Sign-in succeeds → upstream sets the better-auth.session_token cookie.
    // /api/auth/token then fails (returns null jwt). Without signOutSilently
    // the upstream `sessions` row would outlive the failed login by 30 days
    // since the browser drops the cookie via clearAuthCookies.
    mockFetch.mockResolvedValueOnce(
      makeUpstreamResponse(200, { user: { id: "user_1" } }, [
        "better-auth.session_token=opaque_xyz; Path=/; HttpOnly",
      ]),
    );
    mockFetchJwtFromSession.mockResolvedValueOnce(null);

    const response = await POST(
      makeRequest({ email: "test@example.com", password: "password123" }),
    );

    expect(response.status).toBe(503);
    // signOutSilently is called with the upstream session cookie so the
    // sessions row is revoked synchronously.
    expect(mockSignOutSilently).toHaveBeenCalledTimes(1);
    expect(mockSignOutSilently).toHaveBeenCalledWith(
      expect.stringContaining("better-auth.session_token=opaque_xyz"),
      "[auth/login]",
    );
    expect(mockClearAuthCookies).toHaveBeenCalledWith("user");
  });

  it("rejects password login when an org enforces SSO (strictest-org-wins)", async () => {
    const { prisma } = await import("@/lib/prisma");
    const ssoMock = prisma.ssoConfig.findMany as ReturnType<typeof vi.fn>;
    ssoMock.mockResolvedValueOnce([
      {
        id: "sso_strict",
        provider: "GOOGLE_OIDC",
        organizationId: "org_strict",
        breakGlassActiveUntil: null,
      },
    ]);

    const response = await POST(
      makeRequest({ email: "test@example.com", password: "password123" }),
    );

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.code).toBe("sso_required");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("allows login during break-glass window", async () => {
    const { prisma } = await import("@/lib/prisma");
    const ssoMock = prisma.ssoConfig.findMany as ReturnType<typeof vi.fn>;
    ssoMock.mockResolvedValueOnce([
      {
        id: "sso_1",
        provider: "GOOGLE_OIDC",
        organizationId: "org_1",
        breakGlassActiveUntil: new Date(Date.now() + 60_000),
      },
    ]);

    mockFetch.mockResolvedValueOnce(
      makeUpstreamResponse(200, { user: { id: "user_1" } }, [
        "better-auth.session_token=opaque; Path=/",
      ]),
    );
    mockFetchJwtFromSession.mockResolvedValueOnce("rs256_jwt_value");

    const response = await POST(
      makeRequest({ email: "test@example.com", password: "password123" }),
    );

    expect(response.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("returns 503 when better-auth network call fails", async () => {
    mockFetch.mockRejectedValueOnce(new Error("network error"));

    const response = await POST(
      makeRequest({ email: "test@example.com", password: "password123" }),
    );

    expect(response.status).toBe(503);
  });
});
