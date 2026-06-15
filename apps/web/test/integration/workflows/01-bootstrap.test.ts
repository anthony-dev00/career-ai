/**
 * Workflow #1 — Cold-start admin signup + organization bootstrap.
 *
 * Exercises the very first request that ever hits a fresh deployment:
 * `POST /api/admin/signup`. The signup route depends on apps/auth being
 * reachable over HTTP because better-auth owns the credential hash format.
 * Booting apps/auth from inside this test would couple the integration
 * config to fastify+better-auth which is heavier than the rest of the
 * suite — instead we mock the better-auth proxy helpers so the route can
 * exercise its own logic (no-admin-yet check, partial-unique-index error
 * handling, OWNER promotion) against the real Postgres while the JWT
 * minting boundary returns a deterministic fake token.
 *
 * What this test actually proves:
 *   - The "no admin exists yet" pre-flight rejects subsequent signup
 *     attempts with 403 (the partial unique index `users_admin_role_owner_unique`
 *     is the underlying enforcement; the route surfaces it as 403).
 *   - On success, the new User row carries `role="admin"` + `adminRole=OWNER`.
 *   - The OWNER admin can create an Organization and the row carries
 *     `createdByUserId` pointing at them.
 *   - Validation: missing fields → 400.
 *
 * Skipped with a comment (real apps/auth boot needed):
 *   - End-to-end cookie verification (better-auth.session_token + RS256
 *     access_token round-trip). The mock proxy returns a placeholder
 *     access_token so the route's `setAccessTokenCookie` runs, but the
 *     cookie is not a verifiable JWT.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminRole } from "@thorneai/db";

process.env.AUTH_APP_URL = "http://auth.test.local";
process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";

vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: vi.fn().mockResolvedValue({ allowed: true, retryAfterMs: 0 }),
  }),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

// Mock the better-auth proxy. We intercept `fetch` calls to apps/auth and
// return synthetic responses that mirror what the real apps/auth would emit
// for the happy path. The route's own DB mutations run against the real
// test Postgres.
const mockFetchJwt = vi.fn();
const mockSignOut = vi.fn();

vi.mock("@/lib/auth/better-auth-proxy", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/auth/better-auth-proxy")
  >("@/lib/auth/better-auth-proxy");
  return {
    ...actual,
    fetchJwtFromSession: (...args: unknown[]) => mockFetchJwt(...args),
    signOutSilently: (...args: unknown[]) => mockSignOut(...args),
    getAuthAppUrl: () => "http://auth.test.local",
  };
});

import { prisma } from "@/lib/prisma";

import {
  resetWorkflowDB,
  seedUserWithPassword,
} from "./_helpers/seed";

// Capture global fetch so we can stub it per-test for the better-auth call.
const realFetch = globalThis.fetch;

function stubBetterAuthSignUp(opts: {
  status?: number;
  userId?: string;
  setCookie?: string;
  body?: object;
}) {
  globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url.endsWith("/api/auth/sign-up/email")) {
      const headers = new Headers({ "content-type": "application/json" });
      headers.append(
        "set-cookie",
        opts.setCookie ?? "better-auth.session_token=test-session; Path=/",
      );
      return new Response(
        JSON.stringify(opts.body ?? { user: { id: opts.userId ?? "test-user-id" } }),
        { status: opts.status ?? 200, headers },
      );
    }
    // Fall through to whatever the real fetch would do for unknown URLs.
    return realFetch(input);
  }) as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = realFetch;
  vi.clearAllMocks();
});

describe("Workflow 01 — cold-start admin signup + organization bootstrap", () => {
  beforeEach(async () => {
    await resetWorkflowDB();
    mockFetchJwt.mockReset();
    mockSignOut.mockReset();
  });

  it("creates the first OWNER admin from scratch", async () => {
    // Confirm the cold start state — no admins anywhere.
    const adminCountBefore = await prisma.user.count({
      where: { role: "admin" },
    });
    expect(adminCountBefore).toBe(0);

    // Stub better-auth: the route calls /api/auth/sign-up/email upstream.
    // The route itself reads the User row Prisma created via better-auth's
    // own adapter. Because we're not running real apps/auth, we have to
    // create the User row ourselves *before* the route looks it up.
    const email = "first-owner@workflow.test.example";
    await prisma.user.create({
      data: {
        email,
        name: "First Owner",
        role: "user",
        emailVerified: true,
      },
    });

    stubBetterAuthSignUp({ userId: "first-owner-id" });
    mockFetchJwt.mockResolvedValue("fake-jwt-rs256-token");

    const { POST } = await import("@/app/api/admin/signup/route");
    const res = await POST(
      new Request("http://localhost:3000/api/admin/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "First Owner",
          email,
          password: "Owner-Password-1",
        }),
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true });

    // Cookies set: access_token from JWT mint + forwarded session cookie.
    const setCookieHeaders =
      (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ??
      [];
    expect(setCookieHeaders.some((c) => c.startsWith("access_token="))).toBe(true);

    // DB state: the User row was promoted to OWNER.
    const owner = await prisma.user.findUnique({
      where: { email },
      select: { role: true, adminRole: true, emailVerified: true },
    });
    expect(owner).toEqual({
      role: "admin",
      adminRole: AdminRole.OWNER,
      emailVerified: true,
    });
  });

  it("returns 403 when an OWNER already exists (advisory pre-flight)", async () => {
    await seedUserWithPassword({
      email: "existing-owner@workflow.test.example",
      role: "admin",
      adminRole: AdminRole.OWNER,
    });

    const { POST } = await import("@/app/api/admin/signup/route");
    const res = await POST(
      new Request("http://localhost:3000/api/admin/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Second Owner",
          email: "second-owner@workflow.test.example",
          password: "Second-Password-1",
        }),
      }),
    );

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("Admin already exists");

    // No new admin row was created.
    const admins = await prisma.user.count({ where: { role: "admin" } });
    expect(admins).toBe(1);
  });

  it("rejects malformed body with 400", async () => {
    const { POST } = await import("@/app/api/admin/signup/route");
    const res = await POST(
      new Request("http://localhost:3000/api/admin/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "not-an-email" }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("rejects a too-short password with 400", async () => {
    const { POST } = await import("@/app/api/admin/signup/route");
    const res = await POST(
      new Request("http://localhost:3000/api/admin/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Too Short Pwd",
          email: "shortpw@workflow.test.example",
          password: "short",
        }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("partial unique index rejects a SECOND OWNER even via raw insert", async () => {
    await prisma.user.create({
      data: {
        email: "owner-a@workflow.test.example",
        name: "Owner A",
        role: "admin",
        adminRole: AdminRole.OWNER,
      },
    });

    let err: unknown = null;
    try {
      await prisma.user.create({
        data: {
          email: "owner-b@workflow.test.example",
          name: "Owner B",
          role: "admin",
          adminRole: AdminRole.OWNER,
        },
      });
    } catch (e) {
      err = e;
    }
    expect(err).toBeDefined();
    expect(err).toMatchObject({ code: "P2002" });
  });

  it("OWNER admin can create an organization and createdByUserId is recorded", async () => {
    const owner = await seedUserWithPassword({
      email: "creator-owner@workflow.test.example",
      role: "admin",
      adminRole: AdminRole.OWNER,
    });

    const org = await prisma.organization.create({
      data: {
        name: "Bootstrap Org",
        slug: `bootstrap-org-${Date.now()}`,
        loginSlug: `login-bootstrap-${Date.now()}`,
        tokenStartDate: new Date(),
        createdByUserId: owner.user.id,
      },
    });

    expect(org.createdByUserId).toBe(owner.user.id);

    // The OWNER's session can resolve into this org for downstream tests.
    await prisma.user.update({
      where: { id: owner.user.id },
      data: { activeOrganizationId: org.id },
    });
    const refreshed = await prisma.user.findUniqueOrThrow({
      where: { id: owner.user.id },
      select: { activeOrganizationId: true },
    });
    expect(refreshed.activeOrganizationId).toBe(org.id);
  });

  it("non-OWNER admins (e.g. ADMIN, CONTENT_MANAGER) can coexist alongside the OWNER", async () => {
    await seedUserWithPassword({
      email: "owner@workflow.test.example",
      role: "admin",
      adminRole: AdminRole.OWNER,
    });
    await seedUserWithPassword({
      email: "admin-1@workflow.test.example",
      role: "admin",
      adminRole: AdminRole.ADMIN,
    });
    await seedUserWithPassword({
      email: "cm-1@workflow.test.example",
      role: "admin",
      adminRole: AdminRole.CONTENT_MANAGER,
    });

    const counts = await prisma.user.groupBy({
      by: ["adminRole"],
      where: { role: "admin" },
      _count: { _all: true },
    });
    const byRole = Object.fromEntries(
      counts.map((c) => [c.adminRole, c._count._all]),
    );
    expect(byRole.OWNER).toBe(1);
    expect(byRole.ADMIN).toBe(1);
    expect(byRole.CONTENT_MANAGER).toBe(1);
  });
});
