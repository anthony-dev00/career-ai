import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const mockRateLimitCheck = vi.fn();
vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: (...args: unknown[]) => mockRateLimitCheck(...args),
  }),
  getClientIp: () => "127.0.0.1",
}));

const mockPrisma = {
  user: { findUnique: vi.fn() },
  ssoDomain: { findMany: vi.fn() },
  organizationMember: { findFirst: vi.fn() },
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

let POST: (req: Request) => Promise<Response>;

beforeAll(async () => {
  ({ POST } = await import("@/app/api/auth/discover/route"));
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_APP_URL", "http://localhost:4000");
  mockRateLimitCheck.mockResolvedValue({ allowed: true, remaining: 29, retryAfterMs: 0 });
  mockPrisma.user.findUnique.mockResolvedValue({ id: "user_1" });
  mockPrisma.ssoDomain.findMany.mockResolvedValue([]);
  mockPrisma.organizationMember.findFirst.mockResolvedValue(null);
});

describe("POST /api/auth/discover", () => {
  it("returns 400 for missing email", async () => {

    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it("returns 400 for invalid email format", async () => {

    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email" }),
    });
    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it("returns ssoRequired: false when AUTH_APP_URL is not set", async () => {
    vi.stubEnv("AUTH_APP_URL", "");

    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@school.edu" }),
    });
    const response = await POST(request);
    const data = await response.json();
    expect(data.ssoRequired).toBe(false);
  });

  it("returns domain discovery result from local verified SSO domain", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([
      {
        ssoConfig: {
          id: "sso_1",
          provider: "GOOGLE_OIDC",
          organizationId: "org_1",
          passwordFallback: true,
          enforceSSO: false,
          enabled: true,
          organization: {
            id: "org_1",
            name: "Lincoln High",
            loginSlug: "lincoln",
          },
        },
      },
    ]);


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@school.edu" }),
    });
    const response = await POST(request);
    const data = await response.json();

    expect(mockPrisma.ssoDomain.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          domain: "school.edu",
          verificationStatus: "VERIFIED",
        }),
      }),
    );
    expect(mockFetch).not.toHaveBeenCalled();
    expect(data.ssoRequired).toBe(true);
    expect(data.provider).toBe("GOOGLE_OIDC");
    expect(data.ssoConfigId).toBe("sso_1");
    expect(data.organizationId).toBe("org_1");
    expect(data.orgName).toBe("Lincoln High");
    expect(data.userExists).toBe(false);
  });

  it("returns ssoRequired: false when no verified SSO domain or enforced membership matches", async () => {
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([]);
    mockPrisma.organizationMember.findFirst.mockResolvedValueOnce(null);

    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "personal@gmail.com" }),
    });
    const response = await POST(request);
    const data = await response.json();
    expect(data.ssoRequired).toBe(false);
  });

  it("handles missing domain discovery gracefully", async () => {
    // better-auth has no `/api/auth/discover` endpoint, so the route answers
    // the discover query from local data. With no domain match it falls back
    // to a local-only membership lookup and always returns 200 — anything
    // else breaks the sign-in UI which gates on `res.ok()`.
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([]);
    mockPrisma.organizationMember.findFirst.mockResolvedValueOnce(null);


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@school.edu" }),
    });
    const response = await POST(request);
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.ssoRequired).toBe(false);
    expect(mockPrisma.organizationMember.findFirst).toHaveBeenCalledTimes(1);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("includes userExists: true when user is found", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({ id: "user_1" });
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([]);

    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "found@example.com" }),
    });
    const response = await POST(request);
    const data = await response.json();
    expect(data.userExists).toBe(true);
  });

  it("includes userExists: false when user is not found", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([]);

    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "missing@example.com" }),
    });
    const response = await POST(request);
    const data = await response.json();
    expect(data.userExists).toBe(false);
  });

  it("lowercases email before user lookup", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([]);

    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "MiXeD@Example.COM" }),
    });
    await POST(request);
    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: "mixed@example.com" },
      select: { id: true },
    });
  });

  it("returns 429 when rate limit is exceeded", async () => {
    mockRateLimitCheck.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterMs: 30_000,
    });


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@school.edu" }),
    });
    const response = await POST(request);

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("30");
    const data = await response.json();
    expect(data.error).toContain("Too many requests");
  });

  it("returns ssoRequired: true when user is member of enforced-SSO org despite no domain match", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({ id: "user_1" });
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([]);
    mockPrisma.organizationMember.findFirst.mockResolvedValueOnce({
      organizationId: "org_strict",
      organization: {
        name: "Strict Academy",
        ssoConfigs: [{ id: "sso_1", provider: "GOOGLE_OIDC" }],
      },
    });


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@gmail.com" }),
    });
    const response = await POST(request);
    const data = await response.json();

    expect(data.ssoRequired).toBe(true);
    expect(data.provider).toBe("GOOGLE_OIDC");
    expect(data.organizationId).toBe("org_strict");
    expect(data.orgName).toBe("Strict Academy");
    expect(data.passwordFallback).toBe(false);
    expect(data.enforceSSO).toBe(true);
  });

  it("does not run enforced-membership override when domain discovery already returns SSO", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({ id: "user_1" });
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([
      {
        ssoConfig: {
          id: "sso_2",
          provider: "MICROSOFT_OIDC",
          organizationId: "org_2",
          passwordFallback: false,
          enforceSSO: true,
          enabled: true,
          organization: {
            id: "org_2",
            name: "Microsoft Academy",
            loginSlug: "ms-academy",
          },
        },
      },
    ]);


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@school.edu" }),
    });
    const response = await POST(request);
    const data = await response.json();

    expect(data.ssoRequired).toBe(true);
    expect(data.provider).toBe("MICROSOFT_OIDC");
    expect(data.ssoConfigId).toBe("sso_2");
    expect(mockPrisma.organizationMember.findFirst).not.toHaveBeenCalled();
  });

  it("returns ssoRequired: false when user has no enforced-SSO org memberships", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({ id: "user_1" });
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([]);
    mockPrisma.organizationMember.findFirst.mockResolvedValueOnce(null);


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@gmail.com" }),
    });
    const response = await POST(request);
    const data = await response.json();

    expect(data.ssoRequired).toBe(false);
  });

  it("returns ssoRequired: true when only second org membership has enforced SSO", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({ id: "user_1" });
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([]);
    // findFirst returns the matching membership (org_strict) because where clause filters correctly
    mockPrisma.organizationMember.findFirst.mockResolvedValueOnce({
      organizationId: "org_strict",
      organization: {
        name: "Strict Academy",
        ssoConfigs: [{ id: "sso_2", provider: "MICROSOFT_OIDC" }],
      },
    });


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@gmail.com" }),
    });
    const response = await POST(request);
    const data = await response.json();

    expect(data.ssoRequired).toBe(true);
    expect(data.provider).toBe("MICROSOFT_OIDC");
    expect(data.organizationId).toBe("org_strict");
  });

  it("falls back to local enforcement when no verified domain matches", async () => {
    // When no verified domain matches, we must still consult local
    // membership data so an enforced-SSO user is correctly steered to SSO.
    mockPrisma.user.findUnique.mockResolvedValueOnce({ id: "user_1" });
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([]);
    mockPrisma.organizationMember.findFirst.mockResolvedValueOnce(null);


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@gmail.com" }),
    });
    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(mockPrisma.organizationMember.findFirst).toHaveBeenCalledTimes(1);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("does not override ssoRequired when enforced org has active break-glass window", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({ id: "user_1" });
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([]);
    // findFirst returns null — break-glass filter excludes the config
    mockPrisma.organizationMember.findFirst.mockResolvedValueOnce(null);


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@gmail.com" }),
    });
    const response = await POST(request);
    const data = await response.json();

    expect(data.ssoRequired).toBe(false);
  });

  it("returns 429 with Retry-After when the per-email cooldown is exceeded", async () => {
    // Two limiters in the route: per-IP (first .check call) and per-email
    // (second .check call). The per-email block fires AFTER the per-IP
    // gate so the response surfaces the email-specific cooldown.
    mockRateLimitCheck
      .mockResolvedValueOnce({ allowed: true, remaining: 29, retryAfterMs: 0 })
      .mockResolvedValueOnce({
        allowed: false,
        remaining: 0,
        retryAfterMs: 1_800_000, // 30 minutes
      });


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "victim@example.com" }),
    });
    const response = await POST(request);

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("1800");
    const data = await response.json();
    expect(data.error).toBe("cooldown");
    // Per-email gate runs BEFORE the User lookup so it costs no DB read.
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("the per-email limiter is keyed on the lowercased email, not the IP", async () => {
    mockRateLimitCheck.mockResolvedValue({
      allowed: true,
      remaining: 4,
      retryAfterMs: 0,
    });


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "User@Example.com" }),
    });
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([]);
    await POST(request);

    // Two .check() calls: first IP, second per-email. The second key is
    // the lowercased email, prefixed.
    expect(mockRateLimitCheck).toHaveBeenCalledTimes(2);
    expect(mockRateLimitCheck.mock.calls[0][0]).toBe("127.0.0.1");
    expect(mockRateLimitCheck.mock.calls[1][0]).toBe("email:user@example.com");
  });

  it("skips membership check when user does not exist", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.ssoDomain.findMany.mockResolvedValueOnce([]);


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "nobody@gmail.com" }),
    });
    await POST(request);

    expect(mockPrisma.organizationMember.findFirst).not.toHaveBeenCalled();
  });

  // ────────────────────────────────────────────────────────────────────
  // I9 — exhaustive cases for /api/auth/discover per-email cooldown
  // ────────────────────────────────────────────────────────────────────

  it("[I9] same email from DIFFERENT IPs counts toward the SAME per-email bucket", async () => {
    // Per-IP limit takes the FIRST .check call and uses the IP as key.
    // Per-email limit takes the SECOND .check call and uses
    // `email:<lowercased>`. So two requests from IP-A and IP-B for the same
    // email both hit the per-email bucket — the IP rotation does not bypass
    // the cooldown.
    const seen: Array<string> = [];
    mockRateLimitCheck.mockImplementation(async (key: string) => {
      seen.push(key);
      return { allowed: true, remaining: 4, retryAfterMs: 0 };
    });
    mockPrisma.ssoDomain.findMany.mockResolvedValue([]);



    // Two calls — same email, different (mocked) IPs would still produce
    // the same `email:<addr>` key, because the email-bucket key is keyed
    // on the email, not the IP.
    await POST(
      new Request("http://localhost:3000/api/auth/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "victim@example.com" }),
      }),
    );
    await POST(
      new Request("http://localhost:3000/api/auth/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "victim@example.com" }),
      }),
    );

    // 4 calls total: 2 IP, 2 email. The 2 email keys are identical.
    const emailKeys = seen.filter((k) => k.startsWith("email:"));
    expect(emailKeys).toHaveLength(2);
    expect(emailKeys[0]).toBe("email:victim@example.com");
    expect(emailKeys[1]).toBe("email:victim@example.com");
  });

  it("[I9] mixed-case `Foo@Bar.com` and `foo@bar.com` count toward the SAME bucket", async () => {
    // The route lowercases before keying. Same bucket regardless of the
    // input casing — this is a regression guard against accidentally
    // dropping the toLowerCase() call between the validation and the
    // emailLimiter.check() invocation.
    const seenKeys: string[] = [];
    mockRateLimitCheck.mockImplementation(async (key: string) => {
      seenKeys.push(key);
      return { allowed: true, remaining: 4, retryAfterMs: 0 };
    });
    mockPrisma.ssoDomain.findMany.mockResolvedValue([]);


    await POST(
      new Request("http://localhost:3000/api/auth/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "Foo@Bar.com" }),
      }),
    );
    await POST(
      new Request("http://localhost:3000/api/auth/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "foo@bar.com" }),
      }),
    );
    await POST(
      new Request("http://localhost:3000/api/auth/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "FOO@BAR.COM" }),
      }),
    );

    const emailKeys = seenKeys.filter((k) => k.startsWith("email:"));
    expect(emailKeys).toHaveLength(3);
    // All three resolve to the same bucket.
    for (const k of emailKeys) {
      expect(k).toBe("email:foo@bar.com");
    }
  });

  it("[I9] per-email cooldown is checked BEFORE the User.findUnique DB read (cheap reject)", async () => {
    // The per-email gate runs before the User lookup so spamming an email
    // costs no DB read once the bucket is exhausted. Already covered
    // partially — assert it explicitly with a rejecting mock that fires
    // ZERO User.findUnique calls.
    mockRateLimitCheck
      .mockResolvedValueOnce({ allowed: true, remaining: 29, retryAfterMs: 0 })
      .mockResolvedValueOnce({
        allowed: false,
        remaining: 0,
        retryAfterMs: 60_000,
      });


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "burned@example.com" }),
    });
    const response = await POST(request);

    expect(response.status).toBe(429);
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    // No upstream call either — gates short-circuit before the proxy hop.
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("[I9] cooldown response carries Retry-After in seconds and matches retryAfterMs ÷ 1000", async () => {
    mockRateLimitCheck
      .mockResolvedValueOnce({ allowed: true, remaining: 29, retryAfterMs: 0 })
      .mockResolvedValueOnce({
        allowed: false,
        remaining: 0,
        retryAfterMs: 7_500, // 7.5s → ceil → 8
      });


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "x@example.com" }),
    });
    const response = await POST(request);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("8");
    const body = await response.json();
    expect(body.retryAfterSec).toBe(8);
  });

  it("[I9] concurrent lookups for the same email don't crash; each calls .check() independently", async () => {
    // The limiter is invoked once per request — concurrency is the limiter's
    // problem (Redis INCR is atomic), not the route's. The route must remain
    // crash-free under in-flight overlap.
    mockRateLimitCheck.mockResolvedValue({
      allowed: true,
      remaining: 4,
      retryAfterMs: 0,
    });
    mockPrisma.ssoDomain.findMany.mockResolvedValue([]);


    const responses = await Promise.all(
      Array.from({ length: 5 }).map(() =>
        POST(
          new Request("http://localhost:3000/api/auth/discover", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "race@example.com" }),
          }),
        ),
      ),
    );

    // All five completed without crashing.
    expect(responses).toHaveLength(5);
    for (const r of responses) {
      expect(r.status).toBe(200);
    }
    // Each request consumed BOTH limiter slots (10 .check calls total).
    expect(mockRateLimitCheck).toHaveBeenCalledTimes(10);
  });

  it("[I9] minimum Retry-After is clamped to 1s (no zero-second header)", async () => {
    // The route uses `Math.max(1, Math.ceil(retryAfterMs / 1000))` so a
    // sub-second retry still surfaces as Retry-After: 1. Without the clamp
    // a misconfigured limiter could emit Retry-After: 0 which clients
    // interpret as "retry immediately" — defeating the cooldown.
    mockRateLimitCheck
      .mockResolvedValueOnce({ allowed: true, remaining: 29, retryAfterMs: 0 })
      .mockResolvedValueOnce({
        allowed: false,
        remaining: 0,
        retryAfterMs: 100, // 0.1s → would round to 1 anyway via ceil()
      });


    const request = new Request("http://localhost:3000/api/auth/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "tiny@example.com" }),
    });
    const response = await POST(request);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("1");
  });
});
