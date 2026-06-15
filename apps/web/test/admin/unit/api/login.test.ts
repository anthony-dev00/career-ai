import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// /api/admin/login is a thin proxy to better-auth /api/auth/sign-in/email
// plus an isAdmin-claim verification step.
// ---------------------------------------------------------------------------

vi.mock("@/lib/auth", () => ({
  clearAuthCookies: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    user: {
      findUnique: vi.fn(),
    },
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

let rateLimitResponse = { allowed: true, remaining: 4, retryAfterMs: 0 };
vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: () => Promise.resolve(rateLimitResponse),
  }),
  getClientIp: () => "127.0.0.1",
}));

const auditEvents: Array<Record<string, unknown>> = [];
vi.mock("@/lib/auth/audit-log", () => ({
  logSsoAuditEvent: (event: Record<string, unknown>) => {
    auditEvents.push(event);
    return Promise.resolve(undefined);
  },
}));

vi.mock("@/lib/auth/auth-service", () => ({
  AuthServiceUnavailableError: class extends Error {
    constructor() {
      super("auth service unavailable");
      this.name = "AuthServiceUnavailableError";
    }
  },
}));

const mockGetAuthAppUrl = vi.fn(() => "http://auth.test");
const mockBuildCookieHeader = vi.fn(() => "session=abc");
const mockFetchJwt = vi.fn();
const mockForwardSetCookies = vi.fn((_u: unknown, target: Response) => target);
const mockSetAccessTokenCookie = vi.fn(
  (target: Response, _token: string) => target,
);
const mockSignOutSilently = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/auth/better-auth-proxy", () => ({
  getAuthAppUrl: () => mockGetAuthAppUrl(),
  buildBetterAuthProxyHeaders: (
    request: Request,
    headers: Record<string, string>,
  ) => ({
    ...headers,
    origin: request.headers.get("origin") ?? new URL(request.url).origin,
  }),
  buildCookieHeader: (...args: unknown[]) => mockBuildCookieHeader(...args),
  fetchJwtFromSession: (...args: unknown[]) => mockFetchJwt(...args),
  forwardSetCookies: (u: unknown, t: Response) => mockForwardSetCookies(u, t),
  setAccessTokenCookie: (t: Response, tok: string) =>
    mockSetAccessTokenCookie(t, tok),
  signOutSilently: (...args: unknown[]) => mockSignOutSilently(...args),
}));

const mockDecodeJwt = vi.fn();
vi.mock("jose", () => ({
  decodeJwt: (...args: unknown[]) => mockDecodeJwt(...args),
}));

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

// ---------------------------------------------------------------------------
// Handler import — after mocks
// ---------------------------------------------------------------------------

import { POST } from "@/app/api/admin/login/route";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
    };
  };
}

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Helper: succeed at /sign-in/email with a Set-Cookie. */
function mockSignInOk() {
  mockFetch.mockResolvedValueOnce({
    ok: true,
    status: 200,
    headers: new Headers(),
  });
}

function mockSignInUnauthorized() {
  mockFetch.mockResolvedValueOnce({
    ok: false,
    status: 401,
    headers: new Headers(),
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("POST /api/admin/login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rateLimitResponse = { allowed: true, remaining: 4, retryAfterMs: 0 };
    auditEvents.length = 0;
    mockFetchJwt.mockResolvedValue("rs256.jwt.placeholder");
    mockDecodeJwt.mockReturnValue({
      sub: "user-1",
      email: "alice@example.com",
      isAdmin: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 400 for an invalid body", async () => {
    const res = await POST(
      makeRequest({ email: "not-an-email", password: "short" }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Invalid email or password");
  });

  it("returns 401 when better-auth rejects credentials", async () => {
    const { user } = await getMockedPrisma();
    user.findUnique.mockResolvedValue(null);
    mockSignInUnauthorized();

    const res = await POST(
      makeRequest({
        email: "unknown@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("Invalid email or password");
    // Did NOT mint a JWT after a failed sign-in.
    expect(mockFetchJwt).not.toHaveBeenCalled();
  });

  it("returns 403 when sign-in succeeds but user is not an admin", async () => {
    // A non-admin user authenticating against /api/admin/login must be
    // rejected. The route must also call signOutSilently to drop the
    // upstream session it just established.
    const { user } = await getMockedPrisma();
    user.findUnique.mockResolvedValue({ id: "user-1" });
    mockSignInOk();
    mockDecodeJwt.mockReturnValueOnce({ sub: "user-1", isAdmin: false });

    const res = await POST(
      makeRequest({
        email: "alice@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("Not an admin");
    // signOutSilently called with the upstream session cookie + log tag.
    expect(mockSignOutSilently).toHaveBeenCalledWith(
      expect.any(String),
      "[admin/login]",
    );
  });

  it("returns 200 with ok:true on valid admin login", async () => {
    const { user } = await getMockedPrisma();
    user.findUnique.mockResolvedValue({ id: "user-1" });
    mockSignInOk();

    const res = await POST(
      makeRequest({
        email: "alice@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true });
    // JWT minted from the sign-in session, set as access_token cookie.
    expect(mockFetchJwt).toHaveBeenCalled();
    expect(mockSetAccessTokenCookie).toHaveBeenCalledWith(
      expect.anything(),
      "rs256.jwt.placeholder",
    );
  });

  it("normalises email to lowercase before calling better-auth", async () => {
    const { user } = await getMockedPrisma();
    user.findUnique.mockResolvedValue({ id: "user-1" });
    mockSignInOk();

    await POST(
      makeRequest({ email: "ALICE@EXAMPLE.COM", password: "password123" }),
    );

    const signInCall = mockFetch.mock.calls.find(
      (call) =>
        typeof call[0] === "string" &&
        call[0].endsWith("/api/auth/sign-in/email"),
    );
    expect(signInCall).toBeDefined();
    const opts = signInCall?.[1] as { body?: string };
    const parsedBody = opts?.body ? JSON.parse(opts.body) : {};
    expect(parsedBody.email).toBe("alice@example.com");
  });

  it("returns 503 when sign-in succeeds but JWT mint fails", async () => {
    const { user } = await getMockedPrisma();
    user.findUnique.mockResolvedValue({ id: "user-1" });
    mockSignInOk();
    mockFetchJwt.mockResolvedValueOnce(null);

    const res = await POST(
      makeRequest({
        email: "alice@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/Authentication service/i);
    // upstream session row is revoked too, so it doesn't outlive the failure.
    expect(mockSignOutSilently).toHaveBeenCalledWith(
      expect.any(String),
      "[admin/login]",
    );
  });

  it("returns 429 when rate limit is exceeded", async () => {
    rateLimitResponse = { allowed: false, remaining: 0, retryAfterMs: 30_000 };

    const res = await POST(
      makeRequest({ email: "alice@example.com", password: "password123" }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("30");
  });

  it("logs audit event on successful admin login with method=admin_password", async () => {
    const { user } = await getMockedPrisma();
    user.findUnique.mockResolvedValue({ id: "user-1" });
    mockSignInOk();

    await POST(
      makeRequest({ email: "alice@example.com", password: "password123" }),
    );

    const successEvent = auditEvents.find(
      (e) => e.action === "admin.login.success",
    );
    expect(successEvent).toBeDefined();
    expect(successEvent?.result).toBe("success");
    expect((successEvent?.metadata as Record<string, unknown>)?.method).toBe(
      "admin_password",
    );
  });

  it("logs audit event with reason=not_admin when sign-in succeeds but isAdmin=false", async () => {
    const { user } = await getMockedPrisma();
    user.findUnique.mockResolvedValue({ id: "user-1" });
    mockSignInOk();
    mockDecodeJwt.mockReturnValueOnce({ sub: "user-1", isAdmin: false });

    await POST(
      makeRequest({ email: "alice@example.com", password: "password123" }),
    );

    const failEvent = auditEvents.find(
      (e) =>
        e.action === "admin.login.failed" &&
        (e.metadata as Record<string, unknown>)?.reason === "not_admin",
    );
    expect(failEvent).toBeDefined();
    expect(failEvent?.result).toBe("failure");
  });

  it("logs audit event with reason=invalid_password when better-auth rejects", async () => {
    const { user } = await getMockedPrisma();
    user.findUnique.mockResolvedValue({ id: "user-1" });
    mockSignInUnauthorized();

    await POST(
      makeRequest({ email: "alice@example.com", password: "wrongpassword" }),
    );

    const failEvent = auditEvents.find(
      (e) =>
        e.action === "admin.login.failed" &&
        (e.metadata as Record<string, unknown>)?.reason === "invalid_password",
    );
    expect(failEvent).toBeDefined();
  });
});
