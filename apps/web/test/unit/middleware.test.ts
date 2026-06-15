import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

// Mock jose — we control token validation results
const mockJwtVerify = vi.fn<(...args: unknown[]) => unknown>();
const mockCreateRemoteJWKSet = vi.fn<(...args: unknown[]) => unknown>(
  () => "mock-jwks",
);

// jose.errors.JWTExpired is used by verifyAccessToken to distinguish
// "signature valid but expired" from "forged / malformed". The mock
// must expose the class so `instanceof` checks work.
class MockJWTExpired extends Error {
  code = "ERR_JWT_EXPIRED";
}

vi.mock("jose", () => ({
  jwtVerify: (...args: unknown[]) => mockJwtVerify(...args),
  createRemoteJWKSet: (...args: unknown[]) => mockCreateRemoteJWKSet(...args),
  errors: { JWTExpired: MockJWTExpired },
}));

vi.stubEnv("AUTH_APP_URL", "http://localhost:4000");
// Middleware does not read THORNEAI_SECRET — admin auth uses the same
// RS256 JWKS path as user auth. The env var still exists for the print-
// service `x-print-secret` header (apps/print), unrelated to middleware.

// Mock fetch — middleware now delegates refresh to /api/auth/refresh on
// apps/web's own origin (Node runtime, owns the Redis SETNX lock).
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const { config, middleware } = await import("@/middleware");

function makeRequest(
  path: string,
  cookies: Record<string, string> = {},
  headers: Record<string, string> = {},
): NextRequest {
  const url = new URL(path, "http://localhost:3000");
  const req = new NextRequest(url, { headers });
  for (const [name, value] of Object.entries(cookies)) {
    req.cookies.set(name, value);
  }
  return req;
}

/** Helper: stub a successful /api/auth/refresh response. */
function mockRefreshOk(
  accessToken: string,
  expiresIn = 1800,
  setCookies: string[] = [],
) {
  const headers = new Headers();
  for (const cookie of setCookies) {
    headers.append("set-cookie", cookie);
  }
  mockFetch.mockResolvedValueOnce({
    ok: true,
    status: 200,
    headers,
    json: async () => ({ ok: true, accessToken, expiresIn }),
  });
}

/** Helper: stub a failed /api/auth/refresh response. */
function mockRefreshFailed(status = 401) {
  mockFetch.mockResolvedValueOnce({
    ok: false,
    status,
    headers: new Headers(),
    json: async () => ({ error: "Session expired" }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

/** Helper: return a payload with exp far enough in the future to avoid proactive refresh. */
function validPayload(sub: string, extra: Record<string, unknown> = {}) {
  return { sub, exp: Math.floor(Date.now() / 1000) + 3600, ...extra };
}

/** Helper: return a payload expiring soon (within the 5-minute refresh-ahead window). */
function expiringSoonPayload(sub: string) {
  return { sub, exp: Math.floor(Date.now() / 1000) + 120 }; // 2 min left
}

describe("middleware — user routes", () => {
  it("allows request with valid RS256 access_token", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("user_1"),
    });

    const req = makeRequest("/dashboard", { access_token: "valid_jwt" });
    const res = await middleware(req);

    expect(res).toBeInstanceOf(NextResponse);
    expect(res.status).toBe(200);
    // Verify the JWKS / RS256 verification path was exercised.
    expect(mockJwtVerify).toHaveBeenCalledWith(
      "valid_jwt",
      "mock-jwks",
      expect.objectContaining({ algorithms: ["RS256"] }),
    );
  });

  it("redirects to signin when no tokens present", async () => {
    const req = makeRequest("/dashboard");
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/auth/signin");
  });

  it("ignores a legacy user_token cookie and redirects to signin (C3: legacy read-path removed)", async () => {
    // After C3 the middleware no longer reads the legacy `user_token` cookie
    // as proof of identity — only the canonical `access_token`. A browser
    // that still holds only the legacy cookie behaves identically to one
    // with no auth cookie at all: redirect to /auth/signin.
    const req = makeRequest("/dashboard", { user_token: "legacy_jwt" });

    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/auth/signin");
    // Critically: jwtVerify is never called against the legacy cookie,
    // so a previously-trusted HS256 user_token can't slip through.
    expect(mockJwtVerify).not.toHaveBeenCalled();
  });

  it("returns 401 JSON for API paths without token", async () => {
    const req = makeRequest("/api/cv/analysis");
    const res = await middleware(req);

    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("Unauthorized");
  });
});

describe("middleware — retired routes", () => {
  it("does not match removed self-advocacy page or API routes", () => {
    expect(config.matcher).not.toContain("/self-advocacy/:path*");
    expect(config.matcher).not.toContain("/api/self-advocacy/:path*");
  });
});

describe("middleware — RS256 token validation via JWKS", () => {
  it("valid RS256 signature on access_token allows request", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("user_1"),
    });

    const req = makeRequest("/dashboard", { access_token: "rs256_jwt" });
    const res = await middleware(req);

    expect(res.status).toBe(200);
    // Verify it was called with the user JWKS, not THORNEAI_SECRET-derived key
    expect(mockJwtVerify).toHaveBeenCalledWith(
      "rs256_jwt",
      "mock-jwks",
      expect.objectContaining({ algorithms: ["RS256"] }),
    );
  });

  it("invalid RS256 signature returns 307 redirect with cleared cookies", async () => {
    // Token has invalid signature → jwtVerify rejects with non-JWTExpired
    // error → middleware returns "invalid" → skip refresh → redirect
    mockJwtVerify.mockRejectedValueOnce(
      new Error("signature verification failed"),
    );

    const req = makeRequest("/dashboard", { access_token: "tampered_jwt" });
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/auth/signin");
  });

  it("accepts token with isAdmin=true on user routes (admin users have valid access tokens)", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("admin_user_1", { isAdmin: true }),
    });

    const req = makeRequest("/dashboard", { access_token: "admin_jwt" });
    const res = await middleware(req);

    expect(res.status).toBe(200);
  });

  it("accepts token with isAdmin=false on user routes (regression: ordinary user)", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("user_1", { isAdmin: false }),
    });

    const req = makeRequest("/dashboard", { access_token: "user_jwt" });
    const res = await middleware(req);

    expect(res.status).toBe(200);
  });

  it("accepts token on user API path regardless of isAdmin claim", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("user_1"),
    });

    const req = makeRequest("/api/cv/analysis", { access_token: "valid_jwt" });
    const res = await middleware(req);

    expect(res.status).toBe(200);
  });
});

describe("middleware — proactive refresh", () => {
  it("proactively refreshes token that is valid but expiring soon", async () => {
    // Token is valid but expires in 2 minutes (within 5-min refresh-ahead window)
    mockJwtVerify.mockResolvedValueOnce({
      payload: expiringSoonPayload("user_1"),
    });
    mockRefreshOk("fresh_access_token");

    const req = makeRequest("/dashboard", {
      access_token: "almost_expired_token",
      "better-auth.session_token": "opaque_session",
    });
    const res = await middleware(req);

    // Request passes through (200) AND middleware delegated to /api/auth/refresh
    // (single fetch — Redis lock dedups across pods on the route side).
    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/api/auth/refresh" }),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("lets request through even if proactive refresh fails (token still valid)", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: expiringSoonPayload("user_1"),
    });
    mockRefreshFailed(401);

    const req = makeRequest("/dashboard", {
      access_token: "almost_expired_token",
      "better-auth.session_token": "opaque_session",
    });
    const res = await middleware(req);

    // Should still pass — token is valid, just couldn't refresh early
    expect(res.status).toBe(200);
  });

  it("skips the localhost refresh hop entirely when no better-auth session cookie is present", async () => {
    // Regression: don't waste a 401 round-trip when we know upfront the
    // refresh route will reject for missing session.
    mockJwtVerify.mockResolvedValueOnce({
      payload: expiringSoonPayload("user_1"),
    });

    const req = makeRequest("/dashboard", {
      access_token: "almost_expired_token",
      // No better-auth.session_token cookie.
    });
    const res = await middleware(req);

    expect(res.status).toBe(200);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("middleware — reactive refresh (expired token)", () => {
  it("expired token with successful refresh allows request and sets new cookies", async () => {
    // jwtVerify rejects with JWTExpired (signature valid, exp past)
    mockJwtVerify.mockRejectedValueOnce(new MockJWTExpired("Token expired"));
    mockRefreshOk("new_access_token");

    const req = makeRequest("/dashboard", {
      access_token: "expired_token",
      "better-auth.session_token": "opaque_session",
    });
    const res = await middleware(req);

    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/api/auth/refresh" }),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("forwards the new access_token on the request so downstream sees it (reactive path)", async () => {
    // Regression: without the Cookie-header rewrite on ``NextResponse.next``,
    // the first request after the token expires would hit a 401 loop because
    // server components read ``cookies()`` from the original (expired) request
    // and the fresh Set-Cookie only lands on the *next* request.
    mockJwtVerify.mockRejectedValueOnce(new MockJWTExpired("Token expired"));
    mockRefreshOk("forwarded_access_token");

    const req = makeRequest("/dashboard", {
      access_token: "expired_token",
      "better-auth.session_token": "opaque_session",
    });
    const res = await middleware(req);

    expect(res.status).toBe(200);
    // NextResponse.next({ request: { headers } }) sets
    // ``x-middleware-override-headers`` with a comma-separated list of header
    // names and mirrors each as ``x-middleware-request-<name>``. Asserting on
    // those internal headers pins the rewrite behaviour so a future refactor
    // to plain ``NextResponse.next()`` regresses loudly.
    const overrides = res.headers.get("x-middleware-override-headers") ?? "";
    expect(overrides.split(",")).toContain("cookie");
    const forwardedCookie =
      res.headers.get("x-middleware-request-cookie") ?? "";
    expect(forwardedCookie).toContain("access_token=forwarded_access_token");
    // Old token must not linger in the forwarded header, otherwise the order
    // of cookie parsing could still surface the expired value downstream.
    expect(forwardedCookie).not.toContain("access_token=expired_token");
  });

  it("expired token with failed refresh redirects to signin with no reason", async () => {
    mockJwtVerify.mockRejectedValueOnce(new MockJWTExpired("Token expired"));
    mockRefreshFailed(401);

    const req = makeRequest("/dashboard", {
      access_token: "expired_token",
      "better-auth.session_token": "stale_session",
    });
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/auth/signin");
  });

  it("expired token on API path with failed refresh returns 401 JSON", async () => {
    mockJwtVerify.mockRejectedValueOnce(new MockJWTExpired("Token expired"));
    mockRefreshFailed(401);

    const req = makeRequest("/api/cv/analysis", {
      access_token: "expired_token",
      "better-auth.session_token": "stale_session",
    });
    const res = await middleware(req);

    expect(res.status).toBe(401);
  });
});

describe("middleware — refresh delegation contract", () => {
  it("calls /api/auth/refresh exactly once per refresh need (dedup happens in the route)", async () => {
    // Regression: two concurrent requests must each fire one POST to the
    // refresh route. The route's Redis SETNX lock — not the middleware —
    // is responsible for collapsing them down to a single upstream
    // get-session+token round-trip. Middleware's job is just to delegate.
    mockJwtVerify.mockRejectedValue(new MockJWTExpired("Token expired"));
    mockFetch.mockImplementation(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          ok: true,
          accessToken: "fresh_at",
          expiresIn: 1800,
        }),
      }),
    );

    const req1 = makeRequest("/dashboard", {
      access_token: "expired_1",
      "better-auth.session_token": "same_session_value",
    });
    const req2 = makeRequest("/dashboard", {
      access_token: "expired_2",
      "better-auth.session_token": "same_session_value",
    });

    const [res1, res2] = await Promise.all([
      middleware(req1),
      middleware(req2),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    // Each request hits /api/auth/refresh once. Cluster-wide dedup is the
    // route handler's responsibility (Redis SETNX), not the middleware.
    expect(mockFetch).toHaveBeenCalledTimes(2);
    for (const call of mockFetch.mock.calls) {
      expect(call[0]).toEqual(
        expect.objectContaining({ pathname: "/api/auth/refresh" }),
      );
    }
  });

  it("delegates to the in-container loopback (not directly to AUTH_APP_URL)", async () => {
    // Regression: middleware MUST NOT call AUTH_APP_URL/api/auth/get-session
    // or AUTH_APP_URL/api/auth/token directly anymore — those are the
    // upstream calls owned by /api/auth/refresh, where the Redis lock lives.
    //
    // The refresh hop now targets the in-container loopback by default
    // (http://127.0.0.1:3000) rather than `req.nextUrl.origin`. Pods can't
    // always hairpin through the public ingress to fetch themselves, so we
    // skip the external hostname entirely. `INTERNAL_SELF_URL` overrides
    // this for environments where the edge layer is split off the Node
    // container.
    mockJwtVerify.mockResolvedValueOnce({
      payload: expiringSoonPayload("user_1"),
    });
    mockRefreshOk("fresh_access_token");

    const req = makeRequest("/dashboard", {
      access_token: "expiring",
      "better-auth.session_token": "session",
    });
    await middleware(req);

    // Only one fetch — and it's to apps/web's own /api/auth/refresh, NOT
    // upstream apps/auth.
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const url = mockFetch.mock.calls[0]?.[0];
    expect(url).toBeInstanceOf(URL);
    expect((url as URL).origin).toBe("http://127.0.0.1:3000");
    expect((url as URL).pathname).toBe("/api/auth/refresh");
  });

  it("honours INTERNAL_SELF_URL env override for the refresh base URL", async () => {
    // The base URL is read once at module init, so the override only takes
    // effect after stubbing the env and re-importing the module. Guards
    // against regressions like accidentally swapping `??` for `||` or
    // moving the read into a closure that captures the wrong scope.
    vi.stubEnv("INTERNAL_SELF_URL", "http://web-svc.thorneai.svc:3000");
    vi.resetModules();
    try {
      const { middleware: middlewareWithOverride } = await import(
        "@/middleware"
      );

      mockJwtVerify.mockResolvedValueOnce({
        payload: expiringSoonPayload("user_1"),
      });
      mockRefreshOk("fresh_access_token");

      const req = makeRequest("/dashboard", {
        access_token: "expiring",
        "better-auth.session_token": "session",
      });
      await middlewareWithOverride(req);

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const url = mockFetch.mock.calls[0]?.[0];
      expect(url).toBeInstanceOf(URL);
      expect((url as URL).origin).toBe("http://web-svc.thorneai.svc:3000");
      expect((url as URL).pathname).toBe("/api/auth/refresh");
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  it("forwards the request cookie header to /api/auth/refresh verbatim", async () => {
    // The route handler reads the cookie header to extract the better-auth
    // session token (lock key) and to forward to apps/auth's get-session.
    // Middleware MUST forward whatever cookies it sees.
    mockJwtVerify.mockResolvedValueOnce({
      payload: expiringSoonPayload("user_1"),
    });
    mockRefreshOk("fresh_access_token");

    const req = makeRequest("/dashboard", {
      access_token: "expiring",
      "better-auth.session_token": "session_val",
    });
    await middleware(req);

    const init = mockFetch.mock.calls[0]?.[1] as
      | { headers?: Record<string, string> }
      | undefined;
    const cookieHeader = init?.headers?.cookie ?? "";
    expect(cookieHeader).toContain("better-auth.session_token=session_val");
    expect(cookieHeader).toContain("access_token=expiring");
  });

  it("forwards client identity headers to /api/auth/refresh", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: expiringSoonPayload("user_1"),
    });
    mockRefreshOk("fresh_access_token");

    const req = makeRequest(
      "/dashboard",
      {
        access_token: "expiring",
        "better-auth.session_token": "session_val",
      },
      {
        "x-forwarded-for": "203.0.113.10, 10.0.0.2",
        "x-real-ip": "203.0.113.10",
        "user-agent": "vitest-browser",
      },
    );
    await middleware(req);

    const init = mockFetch.mock.calls[0]?.[1] as
      | { headers?: Record<string, string> }
      | undefined;
    expect(init?.headers).toEqual(
      expect.objectContaining({
        "x-forwarded-for": "203.0.113.10, 10.0.0.2",
        "x-real-ip": "203.0.113.10",
        "user-agent": "vitest-browser",
      }),
    );
  });

  it("propagates renewed better-auth session cookies from refresh", async () => {
    mockJwtVerify.mockRejectedValueOnce(new MockJWTExpired("Token expired"));
    mockRefreshOk("fresh_access_token", 1800, [
      "better-auth.session_token=renewed_session; Path=/; HttpOnly; SameSite=Lax",
    ]);

    const req = makeRequest("/dashboard", {
      access_token: "expired",
      "better-auth.session_token": "old_session",
    });
    const res = await middleware(req);

    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("better-auth.session_token=renewed_session");
    const forwardedCookie =
      res.headers.get("x-middleware-request-cookie") ?? "";
    expect(forwardedCookie).toContain(
      "better-auth.session_token=renewed_session",
    );
  });

  it("treats a 503 from the refresh route as a soft failure (no crash)", async () => {
    // The route handler returns 503 when a held-lock waiter times out
    // waiting for the leader. Middleware should treat that the same as any
    // other failure — it's a transient. For an expired token that means
    // redirect to signin; the next request will likely succeed once the
    // leader's refresh lands.
    mockJwtVerify.mockRejectedValueOnce(new MockJWTExpired("Token expired"));
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 503,
      headers: new Headers({ "Retry-After": "1" }),
      json: async () => ({ error: "Refresh in progress" }),
    });

    const req = makeRequest("/dashboard", {
      access_token: "expired",
      "better-auth.session_token": "session",
    });
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/auth/signin");
  });
});

// Gap: JWKS cache behavior
describe("middleware — JWKS cache", () => {
  it("cache miss triggers createRemoteJWKSet, cache hit skips it", async () => {
    // First call already triggered JWKS creation during module import/first test.
    // Reset to check fresh behavior.
    const callCountBefore = mockCreateRemoteJWKSet.mock.calls.length;

    // Two requests should not trigger additional createRemoteJWKSet calls
    // because the JWKS is cached after the first invocation.
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("user_1"),
    });
    const req1 = makeRequest("/dashboard", { access_token: "tok1" });
    await middleware(req1);

    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("user_2"),
    });
    const req2 = makeRequest("/dashboard", { access_token: "tok2" });
    await middleware(req2);

    // createRemoteJWKSet should have been called at most once (during module load)
    // and then cached — no new calls between req1 and req2.
    const callCountAfter = mockCreateRemoteJWKSet.mock.calls.length;
    expect(callCountAfter - callCountBefore).toBeLessThanOrEqual(0);
  });
});

// ── RS256 access_token + isAdmin claim is the ONLY admin-auth path.
// The decision matrix below is the contract.
describe("middleware — admin routes (RS256 + isAdmin only)", () => {
  // 1. Valid RS256 with isAdmin=true → ALLOW (page)
  it("allows admin page when access_token is valid RS256 with isAdmin=true", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("admin_user_1", { isAdmin: true }),
    });

    const req = makeRequest("/admin/dashboard", {
      access_token: "rs256_admin_jwt",
    });
    const res = await middleware(req);

    expect(res.status).toBe(200);
    expect(mockJwtVerify).toHaveBeenCalledWith(
      "rs256_admin_jwt",
      "mock-jwks",
      expect.objectContaining({ algorithms: ["RS256"] }),
    );
  });

  // 2. Valid RS256 with isAdmin=false → REJECT 307 (page)
  it("redirects non-admin RS256 token on admin page to /admin/login with reason=not_admin", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("user_1", { isAdmin: false }),
    });

    const req = makeRequest("/admin/dashboard", {
      access_token: "rs256_non_admin_jwt",
      // A stale HS256 admin_token is present too — must NOT be honored.
      admin_token: "stale_admin_token",
    });
    const res = await middleware(req);

    expect(res.status).toBe(307);
    const location = res.headers.get("Location") ?? "";
    expect(location).toContain("/admin/login");
    expect(location).toContain("reason=not_admin");
    // Only one jwtVerify call — there is no fallback path anymore.
    expect(mockJwtVerify).toHaveBeenCalledTimes(1);
  });

  // 3. Valid RS256 with isAdmin=false on API path → 403 JSON
  it("returns 403 JSON when non-admin RS256 token hits an admin API path", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("user_1", { isAdmin: false }),
    });

    const req = makeRequest("/api/admin/users", {
      access_token: "rs256_non_admin_jwt",
      admin_token: "stale_admin_token",
    });
    const res = await middleware(req);

    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("Forbidden");
    expect(mockJwtVerify).toHaveBeenCalledTimes(1);
  });

  // 4. Missing RS256 + stale HS256 + no better-auth session → REDIRECT
  //    Regression: a stale admin_token MUST NOT grant access.
  it("ignores stale admin_token when access_token is missing (no HS256 path remains)", async () => {
    const req = makeRequest("/admin/dashboard", {
      admin_token: "stale_hs256_admin",
    });
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/admin/login");
    // Critically: jwtVerify was never called — the HS256 verify path has
    // been removed, so a stale admin_token is just an opaque cookie now.
    expect(mockJwtVerify).not.toHaveBeenCalled();
  });

  // 5. Missing RS256 + missing better-auth session → REJECT (page) → /admin/login
  it("redirects to /admin/login when no tokens are present on admin page", async () => {
    const req = makeRequest("/admin/dashboard");
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/admin/login");
    expect(mockJwtVerify).not.toHaveBeenCalled();
  });

  // 6. Missing tokens on API path → 401 JSON
  it("returns 401 JSON when no tokens are present on admin API path", async () => {
    const req = makeRequest("/api/admin/users");
    const res = await middleware(req);

    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("Unauthorized");
  });

  // 7. RS256 valid + isAdmin=true on API path → ALLOW
  it("allows admin API path when access_token is valid RS256 with isAdmin=true", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("admin_user_1", { isAdmin: true }),
    });

    const req = makeRequest("/api/admin/users", {
      access_token: "rs256_admin_jwt",
    });
    const res = await middleware(req);

    expect(res.status).toBe(200);
  });

  // 8. RS256 valid + expiring soon + isAdmin=true (no session) → ALLOW pass-through
  it("allows expiring-soon RS256 admin token without a better-auth session cookie", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: { ...expiringSoonPayload("admin_user_1"), isAdmin: true },
    });

    const req = makeRequest("/admin/dashboard", {
      access_token: "expiring_rs256_admin",
    });
    const res = await middleware(req);

    expect(res.status).toBe(200);
    // No better-auth session → no refresh fetch fires.
    expect(mockFetch).not.toHaveBeenCalled();
  });

  // 9. RS256 expiring soon + isAdmin=true + better-auth session → proactive refresh
  it("proactively refreshes admin token that is valid but expiring soon", async () => {
    // Admin routes share the proactive-refresh hot path with user routes —
    // admins shouldn't fall off a session cliff just because they were idle
    // for a few minutes.
    mockJwtVerify.mockReset();
    mockFetch.mockReset();
    mockJwtVerify.mockResolvedValueOnce({
      payload: { ...expiringSoonPayload("admin_user_1"), isAdmin: true },
    });
    mockRefreshOk("fresh_admin_jwt");

    const req = makeRequest("/admin/dashboard", {
      access_token: "expiring_rs256_admin",
      "better-auth.session_token": "opaque_session",
    });
    const res = await middleware(req);

    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/api/auth/refresh" }),
      expect.objectContaining({ method: "POST" }),
    );
  });

  // 10. Malformed RS256 → REJECT
  it("rejects when RS256 access_token is malformed and no session is present", async () => {
    // Malformed token → jwtVerify rejects with generic Error (not JWTExpired)
    // → middleware returns "invalid" → skip refresh → redirect to login
    mockJwtVerify.mockRejectedValueOnce(new Error("malformed"));

    const req = makeRequest("/admin/dashboard", {
      access_token: "garbage",
      admin_token: "also_garbage",
    });
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/admin/login");
  });

  // 11. Expired RS256 + better-auth session → reactive refresh, allow if new token has isAdmin=true
  it("reactively refreshes expired admin token via better-auth session cookie", async () => {
    // Reset the persistent fallbacks set by other tests so this test's
    // mockReturnValueOnce queue is the only source of truth.
    mockJwtVerify.mockReset();
    mockFetch.mockReset();
    // First jwtVerify: original token expired
    mockJwtVerify.mockRejectedValueOnce(new MockJWTExpired("Token expired"));
    mockRefreshOk("refreshed_admin_jwt");
    // Second jwtVerify: verify the refreshed token (isAdmin=true)
    mockJwtVerify.mockResolvedValueOnce({
      payload: { sub: "admin_user_1", isAdmin: true },
    });

    const req = makeRequest("/admin/dashboard", {
      access_token: "expired_admin_jwt",
      "better-auth.session_token": "opaque_session",
    });
    const res = await middleware(req);

    expect(res.status).toBe(200);
    const forwardedCookie =
      res.headers.get("x-middleware-request-cookie") ?? "";
    expect(forwardedCookie).toContain("access_token=refreshed_admin_jwt");
    expect(forwardedCookie).not.toContain("access_token=expired_admin_jwt");
  });

  // 12. Expired RS256 + better-auth session, but refresh yields isAdmin=false → REJECT
  it("redirects to /admin/login when refresh succeeds but new token is not admin", async () => {
    // Edge case: admin was demoted server-side mid-session. Refresh succeeds
    // but the new token's isAdmin claim is false.
    mockJwtVerify.mockReset();
    mockFetch.mockReset();
    // First jwtVerify: original token expired
    mockJwtVerify.mockRejectedValueOnce(new MockJWTExpired("Token expired"));
    mockRefreshOk("demoted_jwt");
    // Second jwtVerify: refreshed token has isAdmin=false (admin demoted)
    mockJwtVerify.mockResolvedValueOnce({
      payload: { sub: "user_1", isAdmin: false },
    });

    const req = makeRequest("/admin/dashboard", {
      access_token: "expired_admin_jwt",
      "better-auth.session_token": "opaque_session",
    });
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/admin/login");
    expect(res.headers.get("Location")).toContain("reason=not_admin");
  });
});

type AdminRole =
  | "OWNER"
  | "ADMIN"
  | "CONTENT_MANAGER"
  | "ACCOUNT_MANAGER"
  | "SUPPORT";

describe("middleware — admin RBAC role check", () => {
  function makeAdminRequest(path: string, adminRole: AdminRole) {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("admin_1", { isAdmin: true, adminRole }),
    });
    return makeRequest(path, { access_token: "valid_admin" });
  }

  it("redirects SUPPORT accessing /admin/curriculum to /admin/dashboard", async () => {
    const req = makeAdminRequest("/admin/curriculum", "SUPPORT");
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/admin/dashboard");
  });

  it("redirects CONTENT_MANAGER accessing /admin/organizations to /admin/dashboard", async () => {
    const req = makeAdminRequest("/admin/organizations", "CONTENT_MANAGER");
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/admin/dashboard");
  });

  it("redirects SUPPORT accessing /admin/settings to /admin/dashboard", async () => {
    const req = makeAdminRequest("/admin/settings", "SUPPORT");
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/admin/dashboard");
  });

  it("allows CONTENT_MANAGER to access /admin/curriculum", async () => {
    const req = makeAdminRequest("/admin/curriculum", "CONTENT_MANAGER");
    const res = await middleware(req);

    expect(res.status).toBe(200);
  });

  it("allows OWNER to access all restricted routes", async () => {
    const routes = [
      "/admin/settings",
      "/admin/curriculum",
      "/admin/work-simulations",
      "/admin/organizations",
      "/admin/students",
    ];
    for (const route of routes) {
      const req = makeAdminRequest(route, "OWNER");
      const res = await middleware(req);
      expect(res.status).toBe(200);
    }
  });

  it("allows SUPPORT to access /admin/organizations and /admin/students", async () => {
    for (const route of ["/admin/organizations", "/admin/students"]) {
      const req = makeAdminRequest(route, "SUPPORT");
      const res = await middleware(req);
      expect(res.status).toBe(200);
    }
  });

  it("allows any role to access unmapped routes (org-level pass-through)", async () => {
    const req = makeAdminRequest("/admin/some-org-route", "SUPPORT");
    const res = await middleware(req);

    expect(res.status).toBe(200);
  });

  it("allows token with no adminRole claim so server RBAC can load the role", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("admin_1", { isAdmin: true }), // no adminRole claim
    });
    const req = makeRequest("/admin/settings", { access_token: "valid_admin" });
    const res = await middleware(req);

    expect(res.status).toBe(200);
  });

  it("does not redirect token with no adminRole claim accessing an unmapped route", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("admin_1", { isAdmin: true }), // no adminRole claim
    });
    const req = makeRequest("/admin/dashboard", {
      access_token: "valid_admin",
    });
    const res = await middleware(req);

    expect(res.status).toBe(200);
  });

  it("does not match /admin/studentship against /admin/students (boundary check)", async () => {
    const req = makeAdminRequest("/admin/studentship", "SUPPORT");
    const res = await middleware(req);

    // /admin/studentship is not a mapped route — should pass through
    expect(res.status).toBe(200);
  });

  it("does not match /admin/settings-advanced against /admin/settings (boundary check)", async () => {
    const req = makeAdminRequest("/admin/settings-advanced", "SUPPORT");
    const res = await middleware(req);

    expect(res.status).toBe(200);
  });

  it("redirects token with unknown adminRole claim accessing a restricted route", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("admin_1", {
        isAdmin: true,
        adminRole: "UNKNOWN_ROLE",
      }),
    });
    const req = makeRequest("/admin/settings", { access_token: "valid_admin" });
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toContain("/admin/dashboard");
  });

  it("does not redirect on admin API paths — role check is page-only", async () => {
    mockJwtVerify.mockResolvedValueOnce({
      payload: validPayload("admin_1", { isAdmin: true, adminRole: "SUPPORT" }),
    });
    const req = makeRequest("/api/admin/curriculum/something", {
      access_token: "valid_admin",
    });
    const res = await middleware(req);

    // API paths are not role-blocked at middleware level
    expect(res.status).toBe(200);
  });
});

// Gap: public paths bypass auth entirely
describe("middleware — public paths", () => {
  it("allows public API paths without any auth", async () => {
    const req = makeRequest("/api/interview/elevenlabs/webhooks");
    const res = await middleware(req);

    expect(res.status).toBe(200);
    // jwtVerify should NOT have been called
    expect(mockJwtVerify).not.toHaveBeenCalled();
  });

  it("allows SSO callback without auth", async () => {
    const req = makeRequest("/api/auth/sso/callback");
    const res = await middleware(req);

    expect(res.status).toBe(200);
    expect(mockJwtVerify).not.toHaveBeenCalled();
  });

  it("allows admin login page without auth", async () => {
    const req = makeRequest("/admin/login");
    const res = await middleware(req);

    expect(res.status).toBe(200);
    expect(mockJwtVerify).not.toHaveBeenCalled();
  });

  it("allows admin signup page without auth", async () => {
    const req = makeRequest("/admin/signup");
    const res = await middleware(req);

    expect(res.status).toBe(200);
    expect(mockJwtVerify).not.toHaveBeenCalled();
  });

  it("allows unmatched paths (e.g., landing page) without auth", async () => {
    const req = makeRequest("/about");
    const res = await middleware(req);

    expect(res.status).toBe(200);
    expect(mockJwtVerify).not.toHaveBeenCalled();
  });
});
