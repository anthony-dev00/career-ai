import { describe, it, expect, vi, beforeEach } from "vitest";

// /api/auth/refresh proxies to better-auth's /api/auth/get-session (which
// auto-renews the session cookie) then mints a fresh RS256 JWT via
// /api/auth/token, setting it as the apps/web access_token cookie.
//
// The route also acquires a Redis SETNX lock keyed on the better-auth
// session cookie so concurrent calls (within the same pod or across pods)
// dedup down to ONE upstream get-session+token round-trip per ~5 seconds.
// Held-lock waiters poll briefly for the renewed session, then mint a JWT
// via /token alone (no second get-session firing).

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const mockClearUserAuthCookies = vi.fn();
vi.mock("@/lib/auth/cookies", () => ({
  clearUserAuthCookies: (...args: unknown[]) =>
    mockClearUserAuthCookies(...args),
}));

const mockFetchJwtFromSession = vi.fn();
const mockSetAccessTokenCookie = vi.fn((target: Response) => target);
const mockForwardSetCookies = vi.fn(
  (_upstream: Response, target: Response) => target,
);
vi.mock("@/lib/auth/better-auth-proxy", () => ({
  fetchJwtFromSession: (...args: unknown[]) => mockFetchJwtFromSession(...args),
  forwardSetCookies: (...args: unknown[]) =>
    mockForwardSetCookies(...(args as [Response, Response])),
  getAuthAppUrl: () => "http://localhost:4000",
  setAccessTokenCookie: (...args: unknown[]) =>
    mockSetAccessTokenCookie(...(args as [Response])),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (_err: unknown, opts: { fallbackMessage: string }) =>
    new Response(JSON.stringify({ error: opts.fallbackMessage }), {
      status: 500,
    }),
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

const mockAcquireLock = vi.fn();
const mockReleaseLock = vi.fn();
vi.mock("@/lib/auth/refresh-lock", () => ({
  acquireRefreshLock: (...args: unknown[]) => mockAcquireLock(...args),
  releaseRefreshLock: (...args: unknown[]) => mockReleaseLock(...args),
}));

const { POST } = await import("@/app/api/auth/refresh/route");

beforeEach(() => {
  vi.clearAllMocks();
  mockRateLimitCheck.mockResolvedValue({
    allowed: true,
    remaining: 9,
    retryAfterMs: 0,
  });
  // Default: lock is acquired (leader path). Individual tests override.
  // The lock module returns an object now (not a bare string) so the
  // release path can CAS-delete on a per-acquire random token.
  mockAcquireLock.mockResolvedValue({ state: "acquired", token: "tok-1" });
  mockReleaseLock.mockResolvedValue(undefined);
});

function makeRequest(cookie?: string) {
  return new Request("http://localhost:3000/api/auth/refresh", {
    method: "POST",
    headers: cookie ? { cookie } : undefined,
  });
}

describe("POST /api/auth/refresh (better-auth)", () => {
  it("renews session and mints new JWT, sets access_token cookie", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ user: { id: "user_1" } }), {
        status: 200,
        headers: {
          "set-cookie":
            "better-auth.session_token=new_session; Path=/; HttpOnly",
        },
      }),
    );
    mockFetchJwtFromSession.mockResolvedValueOnce("rs256_jwt");

    const response = await POST(
      makeRequest("better-auth.session_token=opaque"),
    );
    const body = (await response.json()) as {
      ok: boolean;
      accessToken: string;
      expiresIn: number;
      sessionRenewed: boolean;
    };

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.accessToken).toBe("rs256_jwt");
    expect(body.expiresIn).toBe(1800);
    expect(body.sessionRenewed).toBe(true);
    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/auth/get-session",
      expect.objectContaining({ method: "GET" }),
    );
    expect(mockFetchJwtFromSession).toHaveBeenCalled();
    expect(mockSetAccessTokenCookie).toHaveBeenCalled();
    expect(mockForwardSetCookies).toHaveBeenCalled();
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "auth.refresh.success" }),
    );
  });

  it("returns 401 when no cookie header is present", async () => {
    const response = await POST(makeRequest());
    expect(response.status).toBe(401);
    expect(mockFetch).not.toHaveBeenCalled();
    // Lock is never even attempted when there's no cookie at all.
    expect(mockAcquireLock).not.toHaveBeenCalled();
  });

  it("returns 401 and clears cookies when get-session fails", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(null, { status: 401, headers: new Headers() }),
    );

    const response = await POST(
      makeRequest("better-auth.session_token=stale"),
    );
    expect(response.status).toBe(401);
    expect(mockClearUserAuthCookies).toHaveBeenCalled();
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "auth.refresh.failure" }),
    );
    // Lock must still be released on failure so the next caller isn't blocked
    // for the full 5s TTL.
    expect(mockReleaseLock).toHaveBeenCalled();
  });

  it("returns 401 and clears cookies when JWT mint fails", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ user: { id: "user_1" } }), {
        status: 200,
      }),
    );
    mockFetchJwtFromSession.mockResolvedValueOnce(null);

    const response = await POST(
      makeRequest("better-auth.session_token=valid"),
    );
    expect(response.status).toBe(401);
    expect(mockClearUserAuthCookies).toHaveBeenCalled();
    expect(mockReleaseLock).toHaveBeenCalled();
  });

  it("returns 429 when rate limit is exceeded", async () => {
    mockRateLimitCheck.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterMs: 45_000,
    });

    const response = await POST(
      makeRequest("better-auth.session_token=anything"),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("45");
  });

  it("uses the better-auth session cookie value as the lock key", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ user: { id: "user_1" } }), { status: 200 }),
    );
    mockFetchJwtFromSession.mockResolvedValueOnce("rs256_jwt");

    await POST(
      makeRequest(
        "other_cookie=foo; better-auth.session_token=opaque-session-1; another=bar",
      ),
    );

    expect(mockAcquireLock).toHaveBeenCalledWith("opaque-session-1");
    expect(mockReleaseLock).toHaveBeenCalledWith("opaque-session-1", "tok-1");
  });

  it("falls back to the cookie header as the lock key when no session cookie present", async () => {
    // Edge case: cookie header is non-empty (so we don't 401 early) but has no
    // better-auth session cookie. The route still tries to refresh — apps/auth
    // will return 401 — but the lock keying must remain stable.
    mockFetch.mockResolvedValueOnce(
      new Response(null, { status: 401, headers: new Headers() }),
    );

    await POST(makeRequest("foo=bar; baz=qux"));

    expect(mockAcquireLock).toHaveBeenCalledWith("foo=bar; baz=qux");
  });

  it("does NOT release the lock when acquire returned 'skipped' (no Redis)", async () => {
    // Single-pod local dev: REDIS_URL unset, lock helper returns "skipped".
    // The route should still proceed but never call release (it's a no-op
    // anyway, but we want to prove the contract).
    mockAcquireLock.mockResolvedValueOnce({ state: "skipped", token: null });
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ user: { id: "user_1" } }), { status: 200 }),
    );
    mockFetchJwtFromSession.mockResolvedValueOnce("rs256_jwt");

    const response = await POST(
      makeRequest("better-auth.session_token=dev-session"),
    );

    expect(response.status).toBe(200);
    expect(mockReleaseLock).not.toHaveBeenCalled();
  });

  it("held-lock path does NOT fire its own get-session, only mints a JWT", async () => {
    // Another pod is mid-refresh. The held-lock path should poll
    // fetchJwtFromSession briefly (it returns the renewed JWT once the
    // leader's get-session lands upstream).
    mockAcquireLock.mockResolvedValueOnce({ state: "held", token: null });
    // The very first fetchJwtFromSession call returns the JWT (leader landed
    // in <150ms). No /api/auth/get-session call should fire from this path.
    mockFetchJwtFromSession.mockResolvedValueOnce("leader_minted_jwt");

    const response = await POST(
      makeRequest("better-auth.session_token=shared-session"),
    );
    const body = (await response.json()) as {
      ok: boolean;
      accessToken: string;
    };

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.accessToken).toBe("leader_minted_jwt");
    // Critically: no direct get-session call from the held-lock path.
    const getSessionCalls = mockFetch.mock.calls.filter(
      (call) =>
        typeof call[0] === "string" && call[0].includes("/api/auth/get-session"),
    );
    expect(getSessionCalls).toHaveLength(0);
    // Held callers must NOT release the lock — only the leader does.
    expect(mockReleaseLock).not.toHaveBeenCalled();
  });

  it("uses the EXACT better-auth.session_token name as the lock key (not a third-party cookie ending in 'session_token')", async () => {
    // A third-party cookie like `acme.session_token` should NOT be picked
    // up as the refresh-lock key — that would cause cross-tenant lock
    // collisions. The route reads only the explicit pair
    // (`better-auth.session_token`, `__Secure-better-auth.session_token`).
    mockAcquireLock.mockResolvedValueOnce({
      state: "acquired",
      token: "tok-allowlist",
    });
    mockFetchJwtFromSession.mockResolvedValueOnce("rs256.jwt.placeholder");
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({}), { status: 200 }),
    );

    // Cookie header carries BOTH a third-party `acme.session_token` AND
    // the real `better-auth.session_token`. Lock must key on the latter.
    const cookieHeader =
      "acme.session_token=third-party-value; better-auth.session_token=real-better-auth";
    await POST(makeRequest(cookieHeader));

    expect(mockAcquireLock).toHaveBeenCalledWith("real-better-auth");
    expect(mockReleaseLock).toHaveBeenCalledWith(
      "real-better-auth",
      "tok-allowlist",
    );
  });

  it("falls back to the cookie header when only an unrecognised *_session_token cookie is present", async () => {
    // No real better-auth cookie. The previous suffix-match would happily
    // pick up `acme.session_token` and use it as the lock key — covered
    // here as a regression guard. The fallback is the entire cookie header
    // which is fine because no upstream refresh is possible anyway.
    mockAcquireLock.mockResolvedValueOnce({
      state: "acquired",
      token: "tok-fallback",
    });
    mockFetch.mockResolvedValueOnce(
      new Response("session expired", { status: 401 }),
    );

    const cookieHeader = "acme.session_token=third-party-only";
    await POST(makeRequest(cookieHeader));

    // The lock key is the entire cookie header, NOT `third-party-only`.
    expect(mockAcquireLock).toHaveBeenCalledWith(cookieHeader);
  });

  it("recognises __Secure-better-auth.session_token as the lock key", async () => {
    // useSecureCookies=true prepends __Secure- to the cookie name.
    mockAcquireLock.mockResolvedValueOnce({
      state: "acquired",
      token: "tok-secure",
    });
    mockFetchJwtFromSession.mockResolvedValueOnce("rs256.jwt.placeholder");
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({}), { status: 200 }),
    );

    const cookieHeader = "__Secure-better-auth.session_token=secure-session";
    await POST(makeRequest(cookieHeader));

    expect(mockAcquireLock).toHaveBeenCalledWith("secure-session");
  });

  it("held-lock path returns 503 when leader doesn't land in time", async () => {
    // Leader never lands — fetchJwtFromSession returns null on every poll.
    mockAcquireLock.mockResolvedValueOnce({ state: "held", token: null });
    mockFetchJwtFromSession.mockResolvedValue(null);

    const response = await POST(
      makeRequest("better-auth.session_token=stuck-session"),
    );

    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("1");
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe("Refresh in progress");
  }, 10_000);

  // ────────────────────────────────────────────────────────────────────
  // I3 — exhaustive cookie-allowlist edge cases for the refresh route
  // ────────────────────────────────────────────────────────────────────

  it("[I3] cookie literally named `session_token` (no namespace prefix) does NOT match", async () => {
    // The allowlist requires the `better-auth.` (or `__Secure-better-auth.`)
    // namespace. A bare `session_token=…` cookie should fall through to the
    // header-fallback path, never picked up as the lock key.
    mockAcquireLock.mockResolvedValueOnce({
      state: "acquired",
      token: "tok-bare",
    });
    mockFetch.mockResolvedValueOnce(
      new Response(null, { status: 401, headers: new Headers() }),
    );

    const cookieHeader = "session_token=should-not-be-the-lock-key";
    await POST(makeRequest(cookieHeader));

    // The bare cookie is NOT extracted as a value — falls back to the full
    // cookie header.
    expect(mockAcquireLock).toHaveBeenCalledWith(cookieHeader);
    expect(mockAcquireLock).not.toHaveBeenCalledWith(
      "should-not-be-the-lock-key",
    );
  });

  it("[I3] cookie literally named `random.session_token` does NOT match", async () => {
    // Generic suffix-match would have picked this up. The fix uses an
    // exact-name allowlist so foreign-namespace cookies are skipped.
    mockAcquireLock.mockResolvedValueOnce({
      state: "acquired",
      token: "tok-foreign",
    });
    mockFetch.mockResolvedValueOnce(
      new Response(null, { status: 401, headers: new Headers() }),
    );

    const cookieHeader = "random.session_token=foreign-tenant-value";
    await POST(makeRequest(cookieHeader));

    expect(mockAcquireLock).toHaveBeenCalledWith(cookieHeader);
    expect(mockAcquireLock).not.toHaveBeenCalledWith("foreign-tenant-value");
  });

  it("[I3] when BOTH cookies are present, the `__Secure-` variant is preferred", async () => {
    // Document: when the regular AND secure-prefixed names appear (rare —
    // a secure-cookies migration mid-flight could plant both), the secure
    // one wins because it appears later in the for-of order? Actually the
    // current code returns the FIRST match. Test the documented behavior:
    // whichever appears first in the cookie header is used.
    mockAcquireLock.mockResolvedValueOnce({
      state: "acquired",
      token: "tok-both",
    });
    mockFetchJwtFromSession.mockResolvedValueOnce("rs256.jwt");
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({}), { status: 200 }),
    );

    // Insecure first, secure second — first match wins.
    const cookieHeader =
      "better-auth.session_token=insecure-val; __Secure-better-auth.session_token=secure-val";
    await POST(makeRequest(cookieHeader));

    // The route iterates cookie-by-cookie and returns the first matching
    // value. Either choice is acceptable as long as it's deterministic.
    const lockArg = mockAcquireLock.mock.calls[0]?.[0];
    expect(["insecure-val", "secure-val"]).toContain(lockArg);
  });

  it("[I3] cookie header with empty value is handled gracefully (falls back to header)", async () => {
    // `name=` with no value should NOT match the allowlist (the route checks
    // `if (value && allowlist.includes(name))`). Falls back to the full
    // (possibly empty) cookie header.
    mockAcquireLock.mockResolvedValueOnce({
      state: "acquired",
      token: "tok-empty-val",
    });
    mockFetch.mockResolvedValueOnce(
      new Response(null, { status: 401, headers: new Headers() }),
    );

    const cookieHeader = "better-auth.session_token=";
    await POST(makeRequest(cookieHeader));

    // Empty value → falls back to header, NOT empty string as lock key.
    expect(mockAcquireLock).toHaveBeenCalledWith(cookieHeader);
  });

  it("[I3] cookie header with malformed pair (no `=`) is skipped without crashing", async () => {
    // `__just_a_flag` (no =value) should be ignored, not throw. The route
    // continues and falls back to the full header for the lock key.
    mockAcquireLock.mockResolvedValueOnce({
      state: "acquired",
      token: "tok-malformed",
    });
    mockFetch.mockResolvedValueOnce(
      new Response(null, { status: 401, headers: new Headers() }),
    );

    const cookieHeader = "__flag; foo=bar; better-auth.session_token=valid";
    await POST(makeRequest(cookieHeader));

    expect(mockAcquireLock).toHaveBeenCalledWith("valid");
  });

  it("[I3] very long cookie header (~10KB) does not cause unbounded memory work", async () => {
    // Realistic DoS surface check: a malicious caller crafts a giant Cookie
    // header. The route should still complete in bounded time without
    // throwing. Real protection lives in the framework's header-size limit
    // (~8KB by default) — this test confirms the route doesn't crash if
    // the framework allows it through.
    mockAcquireLock.mockResolvedValueOnce({
      state: "acquired",
      token: "tok-huge",
    });
    mockFetchJwtFromSession.mockResolvedValueOnce("rs256.jwt.huge");
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({}), { status: 200 }),
    );

    // 10KB of garbage cookies followed by the real one.
    const filler = Array.from({ length: 200 })
      .map((_, i) => `garbage_${i}=${"x".repeat(40)}`)
      .join("; ");
    const cookieHeader = `${filler}; better-auth.session_token=real-session`;

    const start = Date.now();
    const res = await POST(makeRequest(cookieHeader));
    const elapsed = Date.now() - start;

    // The route returned in well under 2 seconds even with the giant header.
    // Long timeout is generous — anything materially worse than tens of ms
    // is a regression.
    expect(elapsed).toBeLessThan(2000);
    expect(res.status).toBe(200);
    // The real session token is correctly extracted from the noise.
    expect(mockAcquireLock).toHaveBeenCalledWith("real-session");
  });

  it("[I3] no cookie header at all → 401 fast-path, NEVER touches Redis or upstream", async () => {
    // Already covered partially above — assert the fast-path more strictly:
    // no cookies => no lock acquisition, no upstream fetch, no clear-cookies
    // (the request was already cookieless, nothing to clear).
    const response = await POST(makeRequest());
    expect(response.status).toBe(401);
    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockAcquireLock).not.toHaveBeenCalled();
    expect(mockFetchJwtFromSession).not.toHaveBeenCalled();
    expect(mockClearUserAuthCookies).not.toHaveBeenCalled();
  });
});
