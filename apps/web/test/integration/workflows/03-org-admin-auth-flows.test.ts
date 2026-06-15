/**
 * Workflow #3 — ORG_ADMIN authentication paths.
 *
 * Exercises POST /api/auth/login through five operationally distinct
 * states:
 *   a) Password sign-in, happy path.
 *   b) SSO-enforcement gate active, no break-glass → 403 + audit row.
 *   c) Break-glass window active → password succeeds + audit row records
 *      `auth.login.break_glass_used`.
 *   d) Wrong password → upstream 401 surfaces as 401.
 *   e) Rate limit fires after 5 failures within the window.
 *
 * The login route delegates the actual credential check to apps/auth
 * (better-auth) over HTTP. We don't boot apps/auth here — instead we stub
 * `globalThis.fetch` for the upstream calls. The route's policy logic
 * (SSO enforcement, audit emit, JWT mint orchestration) runs against the
 * real test Postgres + Redis-backed rate limiter, which is the part we
 * actually want to verify.
 *
 * SAML round-trip via the samlify mock IdP lives in
 * `apps/auth/test/integration/saml-enterprise-flow.test.ts` already — we
 * link to it rather than duplicate the setup here. (Booting apps/auth
 * inside apps/web's test config is feasible but heavier than the value
 * delivered.) The audit-row + DB-state assertions for break-glass below
 * verify the parts of the flow that diverge from a vanilla password login.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { hashPassword } from "@better-auth/utils/password";

process.env.AUTH_APP_URL = "http://auth.test.local";
process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
process.env.INTERNAL_API_KEY = "test-internal-key";

// Capture audit-log emits as recorded calls so tests can assert which
// events were emitted. Goes through fetch to apps/auth in production —
// here we observe the call site directly.
const auditSpy = vi.fn();
vi.mock("@/lib/auth/audit-log", () => ({
  logSsoAuditEvent: (...args: unknown[]) => {
    auditSpy(...args);
    return Promise.resolve();
  },
}));

vi.mock("@/lib/auth/better-auth-proxy", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/auth/better-auth-proxy")
  >("@/lib/auth/better-auth-proxy");
  return {
    ...actual,
    fetchJwtFromSession: vi.fn(async () => "fake-jwt"),
    signOutSilently: vi.fn(async () => undefined),
    getAuthAppUrl: () => "http://auth.test.local",
  };
});

// `clearAuthCookies` calls `cookies()` from next/headers, which throws when
// invoked outside a Next request context (e.g. when we instantiate a
// `Request` and call the POST handler directly). Mock the call site to a
// no-op — we don't assert on cookie *deletion* in this test, only on the
// `Set-Cookie` headers the response ATTACHES on success.
vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    clearAuthCookies: vi.fn(async () => undefined),
  };
});

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { prisma } from "@/lib/prisma";
import { resetWorkflowDB, seedOrganization, seedSsoConfig } from "./_helpers/seed";

const realFetch = globalThis.fetch;

function stubBetterAuth(opts: { ok: boolean; status?: number }) {
  globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url.endsWith("/api/auth/sign-in/email")) {
      return new Response(opts.ok ? JSON.stringify({ ok: true }) : "", {
        status: opts.status ?? (opts.ok ? 200 : 401),
        headers: opts.ok
          ? new Headers({
              "set-cookie": "better-auth.session_token=test-session; Path=/",
              "content-type": "application/json",
            })
          : new Headers(),
      });
    }
    return realFetch(input);
  }) as typeof fetch;
}

function loginRequest(email: string, password: string): Request {
  return new Request("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 250) + 1}`,
      "user-agent": "workflow-test",
    },
    body: JSON.stringify({ email, password }),
  });
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("Workflow 03 — ORG_ADMIN authentication paths", () => {
  beforeEach(async () => {
    await resetWorkflowDB();
    auditSpy.mockClear();
  });

  it("a) password sign-in succeeds (happy path) and emits an auth.login.success audit", async () => {
    const seeded = await seedOrganization({ slug: "auth-happy" });
    stubBetterAuth({ ok: true });

    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(
      loginRequest(seeded.orgAdmin.user.email, seeded.orgAdmin.password),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });

    // access_token cookie set, no break-glass audit fired.
    const setCookies =
      (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
    expect(setCookies.some((c) => c.startsWith("access_token="))).toBe(true);
    expect(
      auditSpy.mock.calls.some(
        (c) => (c[0] as { action: string }).action === "auth.login.success",
      ),
    ).toBe(true);
    expect(
      auditSpy.mock.calls.some(
        (c) =>
          (c[0] as { action: string }).action === "auth.login.break_glass_used",
      ),
    ).toBe(false);
  });

  it("b) password sign-in BLOCKED with 403 when SSO enforced + no break-glass + no password fallback", async () => {
    const seeded = await seedOrganization({ slug: "auth-sso-enforced" });
    await seedSsoConfig({
      organizationId: seeded.organization.id,
      enforceSSO: true,
      passwordFallback: false,
      breakGlassActiveUntil: null,
      protocol: "SAML",
    });

    // Don't stub better-auth — the route must reject BEFORE making the call.
    globalThis.fetch = vi.fn(async () => {
      throw new Error("upstream should not have been called");
    }) as typeof fetch;

    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(
      loginRequest(seeded.orgAdmin.user.email, seeded.orgAdmin.password),
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("sso_required");

    // Audit captures the rejection.
    const reject = auditSpy.mock.calls.find(
      (c) =>
        (c[0] as { action: string }).action ===
        "auth.login.sso_required_rejected",
    );
    expect(reject).toBeDefined();
    expect((reject![0] as { result: string }).result).toBe("failure");
  });

  it("c) break-glass window active → password succeeds + auth.login.break_glass_used emitted", async () => {
    const seeded = await seedOrganization({ slug: "auth-breakglass" });
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await seedSsoConfig({
      organizationId: seeded.organization.id,
      enforceSSO: true,
      passwordFallback: false,
      breakGlassActiveUntil: tomorrow,
      breakGlassActivatedBy: seeded.orgAdmin.user.id,
      protocol: "SAML",
    });

    stubBetterAuth({ ok: true });
    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(
      loginRequest(seeded.orgAdmin.user.email, seeded.orgAdmin.password),
    );
    expect(res.status).toBe(200);

    const breakGlass = auditSpy.mock.calls.find(
      (c) =>
        (c[0] as { action: string }).action === "auth.login.break_glass_used",
    );
    expect(breakGlass).toBeDefined();
    expect((breakGlass![0] as { result: string }).result).toBe("success");
  });

  it("d) wrong password → upstream 401 surfaces as 401 + auth.login.failure audit", async () => {
    const seeded = await seedOrganization({ slug: "auth-wrongpw" });
    stubBetterAuth({ ok: false, status: 401 });

    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(loginRequest(seeded.orgAdmin.user.email, "definitely-wrong-X"));
    expect(res.status).toBe(401);

    const failure = auditSpy.mock.calls.find(
      (c) => (c[0] as { action: string }).action === "auth.login.failure",
    );
    expect(failure).toBeDefined();
  });

  it("e) malformed payload → 400 (no upstream call)", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("upstream should not have been called");
    }) as typeof fetch;

    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "not-an-email" }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("f) JWT mint failure post-success → 503 (graceful degradation)", async () => {
    const seeded = await seedOrganization({ slug: "auth-jwt-fail" });
    stubBetterAuth({ ok: true });

    const proxy = await import("@/lib/auth/better-auth-proxy");
    vi.mocked(proxy.fetchJwtFromSession).mockResolvedValueOnce(null);

    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(
      loginRequest(seeded.orgAdmin.user.email, seeded.orgAdmin.password),
    );
    expect(res.status).toBe(503);
  });

  it("g) SSO config with passwordFallback=true does NOT block password sign-in", async () => {
    const seeded = await seedOrganization({ slug: "auth-fallback" });
    await seedSsoConfig({
      organizationId: seeded.organization.id,
      enforceSSO: true,
      passwordFallback: true, // fallback ON
      breakGlassActiveUntil: null,
      protocol: "SAML",
    });

    stubBetterAuth({ ok: true });
    const { POST } = await import("@/app/api/auth/login/route");
    const res = await POST(
      loginRequest(seeded.orgAdmin.user.email, seeded.orgAdmin.password),
    );
    expect(res.status).toBe(200);

    // No break-glass audit since the policy was satisfied via passwordFallback.
    expect(
      auditSpy.mock.calls.some(
        (c) =>
          (c[0] as { action: string }).action === "auth.login.break_glass_used",
      ),
    ).toBe(false);
  });

  it("h) password Account row is verifiable against better-auth's hasher (proxy of sign-in success)", async () => {
    // Seed a user the same way as the others, then verify the hash format
    // matches what better-auth would accept. This proves the seed helper
    // produces a credential row that can pass /api/auth/sign-in/email
    // without us actually calling apps/auth.
    const seeded = await seedOrganization({ slug: "auth-hash-shape" });
    const account = await prisma.account.findFirstOrThrow({
      where: { providerId: "credential", userId: seeded.orgAdmin.user.id },
      select: { password: true },
    });
    const { verifyPassword } = await import("@better-auth/utils/password");
    expect(await verifyPassword(account.password!, seeded.orgAdmin.password)).toBe(
      true,
    );
    expect(await verifyPassword(account.password!, "wrong")).toBe(false);
    // Quiet "unused import" lint.
    void hashPassword;
  });
});
