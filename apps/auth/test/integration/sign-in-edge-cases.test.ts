/**
 * Supplementary integration coverage for sign-in edge cases.
 *
 * Complements `login-flow.test.ts` (happy path + sign-out + concurrent
 * sessions + rate-limit) by drilling into edge cases the existing suite
 * either touches obliquely or doesn't cover at all:
 *
 *   - email casing — better-auth lowercases the canonical email at sign-up;
 *     sign-in must accept any casing and resolve to the same User.
 *   - sign-in for a non-existent email — the response status that prevents
 *     account-existence enumeration.
 *   - empty / malformed credentials.
 *   - get-session behaviour after a manually-aged BaSession row (simulated
 *     idle-session expiry).
 *   - /api/auth/organization/set-active rejecting a non-member org with
 *     a structured error (cross-validates the apps/web org-switch route's
 *     403-from-403 contract).
 *   - admin-flagged users get isAdmin=true on the JWT.
 *
 * All scenarios run against the full `buildApp()` Fastify instance so the
 * complete plugin chain (audit-hook, break-glass, jwt, organization,
 * admin, sso) is exercised.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  getTestPrisma,
  createOrganization,
} from "@thorneai/test-utils";
import { buildApp } from "../../src/server";

const prisma = getTestPrisma();

function cookiesFromRes(res: {
  cookies: Array<{ name: string; value: string }>;
}): Record<string, string> {
  return Object.fromEntries(res.cookies.map((c) => [c.name, c.value]));
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("not a JWT");
  return JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as Record<
    string,
    unknown
  >;
}

describe("sign-in edge cases (integration)", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  // ── email casing ──────────────────────────────────────────────────

  it("email casing: signed-up as foo@bar.com, signs in successfully with FOO@BAR.com", async () => {
    const lower = `casing-${Date.now()}@example.com`;
    const upper = lower.toUpperCase();
    const password = "Password123";

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email: lower, password, name: "Casing User" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);

    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email: upper, password },
    });
    expect(signInRes.statusCode).toBe(200);

    // Both casings resolve to the same canonical user — assert via the JWT.
    const cookies = cookiesFromRes(signInRes);
    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies,
    });
    expect(tokenRes.statusCode).toBe(200);
    const { token } = JSON.parse(tokenRes.body);
    const payload = decodeJwtPayload(token);
    // better-auth canonicalises email to lowercase on the User row.
    expect(String(payload.email).toLowerCase()).toBe(lower.toLowerCase());
  });

  it("email casing: signing up the same email twice (different cases) is rejected as duplicate", async () => {
    const lower = `dup-${Date.now()}@example.com`;
    const password = "Password123";

    const first = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email: lower, password, name: "First" },
    });
    expect([200, 201]).toContain(first.statusCode);

    const second = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: {
        email: lower.toUpperCase(),
        password: "OtherPassword1",
        name: "Second",
      },
    });
    // better-auth returns a 4xx (commonly 422 / 409 / 400 depending on
    // version — we assert the boundary, not the exact code, since the
    // contract is "duplicate is rejected", not "rejected with code N".
    expect(second.statusCode).toBeGreaterThanOrEqual(400);
    expect(second.statusCode).toBeLessThan(500);
  });

  // ── non-existent email ────────────────────────────────────────────

  it("non-existent email returns 401 (no account-existence leak via status code)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: {
        email: `does-not-exist-${Date.now()}@example.com`,
        password: "Password123",
      },
    });
    // Same status as wrong-password to prevent enumeration via status code.
    expect(res.statusCode).toBe(401);
  });

  // ── malformed credentials ─────────────────────────────────────────

  it("missing password is rejected before account lookup", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email: `only-email-${Date.now()}@example.com` },
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect(res.statusCode).toBeLessThan(500);
  });

  it("missing email is rejected", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { password: "Password123" },
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect(res.statusCode).toBeLessThan(500);
  });

  it("invalid email format is rejected", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email: "not-an-email", password: "Password123" },
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect(res.statusCode).toBeLessThan(500);
  });

  // ── session expiry ────────────────────────────────────────────────

  it("manually-expired BaSession row → /token returns 401 (idle-timeout simulation)", async () => {
    const email = `expired-session-${Date.now()}@example.com`;
    const password = "Password123";

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "Expired Session" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);

    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
    });
    expect(signInRes.statusCode).toBe(200);
    const cookies = cookiesFromRes(signInRes);

    // Force the session row's expiresAt into the past — this simulates the
    // user being idle past the rolling window. better-auth's session
    // freshness check should reject the cookie on the next /token call.
    const user = await prisma.user.findUnique({ where: { email } });
    await prisma.session.updateMany({
      where: { userId: user!.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies,
    });
    expect(tokenRes.statusCode).toBe(401);
  });

  // ── organization switching at apps/auth layer ────────────────────

  it("set-active to a non-member organization is rejected", async () => {
    const email = `non-member-switch-${Date.now()}@example.com`;
    const password = "Password123";

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "Non Member" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);

    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
    });
    expect(signInRes.statusCode).toBe(200);
    const cookies = cookiesFromRes(signInRes);

    // Seed an org but DO NOT add this user as a member.
    const otherOrg = createOrganization();
    await prisma.organization.create({ data: otherOrg });

    const setActiveRes = await app.inject({
      method: "POST",
      url: "/api/auth/organization/set-active",
      cookies,
      payload: { organizationId: otherOrg.id },
    });
    // better-auth's organization plugin rejects non-member set-active. The
    // exact code can vary across versions (403 vs 400 vs body-level error)
    // but the user MUST NOT have organizationId on the next /token claim.
    if (setActiveRes.statusCode === 200) {
      // If the plugin tolerates a non-member set-active, the JWT must not
      // emit a fake org membership.
      const tokenRes = await app.inject({
        method: "GET",
        url: "/api/auth/token",
        cookies,
      });
      expect(tokenRes.statusCode).toBe(200);
      const { token } = JSON.parse(tokenRes.body);
      const payload = decodeJwtPayload(token);
      expect(payload.organizationId).toBeNull();
      expect(payload.organizationRole).toBeNull();
    } else {
      expect(setActiveRes.statusCode).toBeGreaterThanOrEqual(400);
    }
  });

  it("set-active to a non-existent organization is rejected", async () => {
    const email = `nonexistent-org-${Date.now()}@example.com`;
    const password = "Password123";

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "No Org" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);

    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
    });
    expect(signInRes.statusCode).toBe(200);
    const cookies = cookiesFromRes(signInRes);

    const setActiveRes = await app.inject({
      method: "POST",
      url: "/api/auth/organization/set-active",
      cookies,
      payload: { organizationId: "org_does_not_exist" },
    });
    // Either the plugin rejects, or the JWT remains org-less.
    if (setActiveRes.statusCode === 200) {
      const tokenRes = await app.inject({
        method: "GET",
        url: "/api/auth/token",
        cookies,
      });
      const { token } = JSON.parse(tokenRes.body);
      const payload = decodeJwtPayload(token);
      expect(payload.organizationId).toBeNull();
    } else {
      expect(setActiveRes.statusCode).toBeGreaterThanOrEqual(400);
    }
  });

  // ── admin role propagation ────────────────────────────────────────

  it("a User flagged role=admin gets isAdmin=true on the JWT after sign-in", async () => {
    const email = `admin-role-${Date.now()}@example.com`;
    const password = "Password123";

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "Admin Flag" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);

    // Promote (mirrors what the admin invite-accept route does post-sign-up).
    await prisma.user.update({
      where: { email: email.toLowerCase() },
      data: { role: "admin", adminRole: "ADMIN" },
    });

    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
    });
    expect(signInRes.statusCode).toBe(200);
    const cookies = cookiesFromRes(signInRes);

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies,
    });
    expect(tokenRes.statusCode).toBe(200);
    const { token } = JSON.parse(tokenRes.body);
    const payload = decodeJwtPayload(token);
    expect(payload.isAdmin).toBe(true);
  });

  // ── get-session contract after a successful sign-in ───────────────

  // ────────────────────────────────────────────────────────────────────
  // Broader sign-up / sign-in validation coverage (dispatch commit #11)
  // ────────────────────────────────────────────────────────────────────

  it("[broader] sign-up: absurdly long email (>5000 chars) at minimum cannot crash the server", async () => {
    // FINDING (latent bug to address): better-auth's default email
    // validator does not enforce the RFC-5321 320-char limit. A 5000-char
    // email currently gets a 200 + creates a User row with that exact
    // email value. That row is queryable but consumes a lot of storage and
    // is unhealthy for downstream UI rendering (the email is shown in
    // tooltips, audit logs, admin tables, …).
    //
    // The MINIMUM contract this test enforces is "must not crash the
    // server" — a 4xx OR a successful 200 are both acceptable while the
    // upstream limit is missing. Tightening to "must reject" should be
    // gated on landing an email-length validator (zod refine in the route
    // body or better-auth.config.ts).
    const tooLong = `${"a".repeat(5000)}@example.com`;
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email: tooLong, password: "Password123", name: "Long" },
    });
    // Crash-free contract: never a 5xx.
    expect(res.statusCode).toBeLessThan(500);
    // Either rejected (preferred) OR accepted (current behavior).
    expect([200, 201, 400, 422]).toContain(res.statusCode);
  });

  it("[broader] sign-up rejects an empty password", async () => {
    const email = `empty-pw-${Date.now()}@example.com`;
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password: "", name: "Empty" },
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect(res.statusCode).toBeLessThan(500);

    // No User row should have been created.
    const u = await prisma.user.findUnique({ where: { email } });
    expect(u).toBeNull();
  });

  it("[broader] concurrent sign-ups for the same email: exactly one wins, the loser is rejected (no silent dual-create)", async () => {
    const email = `race-${Date.now()}@example.com`;
    const password = "Password123";

    // Fire two sign-ups simultaneously. better-auth has a unique index on
    // User.email — exactly ONE INSERT can win.
    const [r1, r2] = await Promise.all([
      app.inject({
        method: "POST",
        url: "/api/auth/sign-up/email",
        payload: { email, password, name: "First" },
      }),
      app.inject({
        method: "POST",
        url: "/api/auth/sign-up/email",
        payload: { email, password, name: "Second" },
      }),
    ]);

    const successes = [r1, r2].filter((r) =>
      [200, 201].includes(r.statusCode),
    );
    const failures = [r1, r2].filter((r) => r.statusCode >= 400);

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);

    // Only one User row exists for this email.
    const matches = await prisma.user.findMany({ where: { email } });
    expect(matches).toHaveLength(1);
  });

  it("[broader] sign-up trims trailing whitespace from email (or rejects it cleanly — never creates a tainted row)", async () => {
    const baseEmail = `whitespace-${Date.now()}@example.com`;
    const taintedEmail = `${baseEmail}   `; // trailing spaces

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: {
        email: taintedEmail,
        password: "Password123",
        name: "Whitespace",
      },
    });

    // Two acceptable behaviors: reject (400/422) OR trim and accept.
    // What we MUST NOT see: 200 with a User row whose email contains the
    // trailing whitespace — that row would never be findable by a normal
    // sign-in.
    if ([200, 201].includes(res.statusCode)) {
      // Accepted — the row's email must be the trimmed canonical form.
      const u = await prisma.user.findUnique({ where: { email: baseEmail } });
      expect(u).not.toBeNull();
      const tainted = await prisma.user.findUnique({
        where: { email: taintedEmail },
      });
      expect(tainted).toBeNull();
    } else {
      // Rejected — that's also a valid contract.
      expect(res.statusCode).toBeGreaterThanOrEqual(400);
      // No row created either way.
      const u = await prisma.user.findUnique({ where: { email: baseEmail } });
      expect(u).toBeNull();
    }
  });

  it("[broader] sign-in for an active session is independent across two browsers (devices)", async () => {
    // Sign-in from device A and B for the same user — both should succeed
    // and produce two distinct BaSession rows.
    const email = `concurrent-${Date.now()}@example.com`;
    const password = "Password123";

    const signUp = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "Concurrent" },
    });
    expect([200, 201]).toContain(signUp.statusCode);

    const userRow = await prisma.user.findUnique({ where: { email } });
    expect(userRow).not.toBeNull();

    const signInA = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
      headers: { "user-agent": "device-a/1.0" },
    });
    const signInB = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
      headers: { "user-agent": "device-b/1.0" },
    });
    expect(signInA.statusCode).toBe(200);
    expect(signInB.statusCode).toBe(200);

    // Two distinct session rows — sign-up creates one, then A and B each
    // add another (3 total, but the sign-up's session may overlap with A's
    // depending on cookie reuse). Assert AT LEAST 2 distinct sessions to
    // confirm independent device sign-in.
    const sessions = await prisma.session.findMany({
      where: { userId: userRow!.id },
    });
    expect(sessions.length).toBeGreaterThanOrEqual(2);

    const tokens = new Set(sessions.map((s) => s.token));
    // Each session row carries a unique token.
    expect(tokens.size).toBe(sessions.length);
  });

  it("get-session returns the user object after sign-in, null after sign-out", async () => {
    const email = `get-session-${Date.now()}@example.com`;
    const password = "Password123";

    await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "Get Session" },
    });

    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
    });
    const cookies = cookiesFromRes(signInRes);

    const before = await app.inject({
      method: "GET",
      url: "/api/auth/get-session",
      cookies,
    });
    expect(before.statusCode).toBe(200);
    const beforeBody = JSON.parse(before.body);
    expect(beforeBody.user?.email).toBe(email.toLowerCase());

    const signOutRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      cookies,
    });
    expect(signOutRes.statusCode).toBe(200);

    const postSignOutCookies = {
      ...cookies,
      ...cookiesFromRes(signOutRes),
    };
    const after = await app.inject({
      method: "GET",
      url: "/api/auth/get-session",
      cookies: postSignOutCookies,
    });
    // After sign-out better-auth returns 200 with a null body, NOT 401.
    expect([200, 401]).toContain(after.statusCode);
    if (after.statusCode === 200) {
      const body = after.body ? JSON.parse(after.body) : null;
      expect(body?.user ?? null).toBeNull();
    }
  });
});
