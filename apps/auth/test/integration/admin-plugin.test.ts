import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { getTestPrisma } from "@thorneai/test-utils";
import { buildApp } from "../../src/server";

/**
 * better-auth admin plugin coverage.
 *
 * Drives the REAL `apps/auth/src/lib/better-auth.ts` instance mounted via the
 * Fastify `buildApp` harness. Each scenario asserts the plugin enforces
 * role-based access control, ban semantics, and impersonation correctly.
 *
 * Coverage taxonomy:
 *   1.  list-user-sessions FORBIDDEN for role="user"
 *   2.  list-user-sessions OK for role="admin"
 *   3.  revoke-user-session deletes the targeted session
 *   4.  revoke-user-sessions deletes ALL sessions for a user
 *   5.  ban-user sets banned/banReason/banExpires(At) and revokes sessions
 *   6.  banned user cannot sign in
 *   7.  expired ban auto-clears on next sign-in (plugin's session.create.before)
 *   8.  unban-user clears the banned flag
 *   9.  impersonate-user creates a session with impersonatedBy + JWT carries target's claims
 *   10. impersonation session expires after the configured duration
 *   11. AUTH_LOGIN_SUCCESS audit row still fires for admin sign-ins (regression)
 *   12. JWT isAdmin claim is true for an admin sign-in
 */

const prisma = getTestPrisma();

function cookiesFromRes(res: {
  cookies: Array<{ name: string; value: string }>;
}): Record<string, string> {
  return Object.fromEntries(res.cookies.map((c) => [c.name, c.value]));
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("not a JWT");
  return JSON.parse(
    Buffer.from(parts[1]!, "base64url").toString("utf8"),
  ) as Record<string, unknown>;
}

/**
 * Build an admin user via the sign-up endpoint, then promote them to
 * `role="admin"` directly in Prisma. Returns the user's id, email, and a
 * sign-in cookie jar usable for admin endpoints.
 */
async function createSignedInAdmin(
  app: FastifyInstance,
  password = "Password123",
): Promise<{ id: string; email: string; cookies: Record<string, string> }> {
  const email = `admin-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.com`;
  const signUpRes = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    payload: { email, password, name: "Test Admin" },
  });
  expect([200, 201]).toContain(signUpRes.statusCode);
  const userId: string = JSON.parse(signUpRes.body).user.id;

  // Promote to admin. Use Prisma directly because the only way to set the
  // admin role via better-auth is through the admin/set-role endpoint, which
  // ITSELF requires an admin caller — chicken-and-egg.
  await prisma.user.update({
    where: { id: userId },
    data: { role: "admin", adminRole: "ADMIN" },
  });

  // Re-sign-in so the cookie's session reflects the post-update user state.
  const signInRes = await app.inject({
    method: "POST",
    url: "/api/auth/sign-in/email",
    payload: { email, password },
  });
  expect(signInRes.statusCode).toBe(200);
  return { id: userId, email, cookies: cookiesFromRes(signInRes) };
}

/** Sign up a vanilla user, return id + cookies. */
async function createSignedInUser(
  app: FastifyInstance,
  password = "Password123",
): Promise<{ id: string; email: string; cookies: Record<string, string> }> {
  const email = `user-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.com`;
  const signUpRes = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    payload: { email, password, name: "Test User" },
  });
  expect([200, 201]).toContain(signUpRes.statusCode);
  const userId: string = JSON.parse(signUpRes.body).user.id;
  return { id: userId, email, cookies: cookiesFromRes(signUpRes) };
}

describe("better-auth admin plugin (real auth instance)", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  // ── Scenario 1 — non-admin caller is rejected ────────────────────────────

  it("scenario 1: non-admin (role=user) calling list-user-sessions returns 403", async () => {
    const user = await createSignedInUser(app);
    const target = await createSignedInUser(app);

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/admin/list-user-sessions",
      cookies: user.cookies,
      payload: { userId: target.id },
    });
    expect(res.statusCode).toBe(403);
  });

  // ── Scenario 2 — admin caller succeeds ──────────────────────────────────

  it("scenario 2: admin caller listing user sessions returns the array", async () => {
    const admin = await createSignedInAdmin(app);
    const target = await createSignedInUser(app);

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/admin/list-user-sessions",
      cookies: admin.cookies,
      payload: { userId: target.id },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(Array.isArray(body.sessions)).toBe(true);
    // The target signed up (which establishes a session) — expect ≥1.
    expect(body.sessions.length).toBeGreaterThanOrEqual(1);
    expect(body.sessions[0]).toMatchObject({ userId: target.id });
  });

  // ── Scenario 3 — revoke-user-session deletes a single session ───────────

  it("scenario 3: admin revoke-user-session deletes the targeted session row", async () => {
    const admin = await createSignedInAdmin(app);
    const target = await createSignedInUser(app);

    // Look up the target's session token via Prisma (admin endpoint returns
    // the session shape; doing it directly here keeps the assertion simple).
    const session = await prisma.session.findFirstOrThrow({
      where: { userId: target.id },
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/admin/revoke-user-session",
      cookies: admin.cookies,
      payload: { sessionToken: session.token },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toMatchObject({ success: true });

    const after = await prisma.session.findFirst({
      where: { token: session.token },
    });
    expect(after).toBeNull();
  });

  // ── Scenario 4 — revoke-user-sessions wipes ALL sessions ────────────────

  it("scenario 4: admin revoke-user-sessions deletes every session for the target", async () => {
    const admin = await createSignedInAdmin(app);
    const target = await createSignedInUser(app);

    // Create a second session for the target by signing in again (separate
    // sign-up established the first; sign-in/email creates another).
    const password = "Password123";
    // Look up email via the existing user row so we can re-sign-in.
    const targetRow = await prisma.user.findUniqueOrThrow({
      where: { id: target.id },
    });
    const reSignIn = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email: targetRow.email, password },
    });
    expect(reSignIn.statusCode).toBe(200);

    const before = await prisma.session.count({
      where: { userId: target.id },
    });
    expect(before).toBeGreaterThanOrEqual(2);

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/admin/revoke-user-sessions",
      cookies: admin.cookies,
      payload: { userId: target.id },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toMatchObject({ success: true });

    const after = await prisma.session.count({
      where: { userId: target.id },
    });
    expect(after).toBe(0);
  });

  // ── Scenario 5 — ban-user persists the metadata ─────────────────────────

  it("scenario 5: ban-user sets banned/banReason/banExpiresAt and deletes target sessions", async () => {
    const admin = await createSignedInAdmin(app);
    const target = await createSignedInUser(app);

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/admin/ban-user",
      cookies: admin.cookies,
      payload: {
        userId: target.id,
        banReason: "Test ban",
        banExpiresIn: 60 * 60, // 1 hour
      },
    });
    expect(res.statusCode).toBe(200);

    const banned = await prisma.user.findUniqueOrThrow({
      where: { id: target.id },
    });
    expect(banned.banned).toBe(true);
    expect(banned.banReason).toBe("Test ban");
    expect(banned.banExpiresAt).not.toBeNull();
    // banExpiresIn=3600s → banExpiresAt should be ~1 hour in the future.
    const deltaSec =
      (banned.banExpiresAt!.getTime() - Date.now()) / 1000;
    expect(deltaSec).toBeGreaterThan(60 * 50);
    expect(deltaSec).toBeLessThan(60 * 70);

    // ban-user also wipes existing sessions per better-auth docs.
    const remaining = await prisma.session.count({
      where: { userId: target.id },
    });
    expect(remaining).toBe(0);
  });

  // ── Scenario 6 — banned user cannot sign in ─────────────────────────────

  it("scenario 6: a banned user is rejected at sign-in (the session.create.before hook throws BANNED_USER)", async () => {
    const admin = await createSignedInAdmin(app);
    const target = await createSignedInUser(app);
    const targetRow = await prisma.user.findUniqueOrThrow({
      where: { id: target.id },
    });

    await app.inject({
      method: "POST",
      url: "/api/auth/admin/ban-user",
      cookies: admin.cookies,
      payload: {
        userId: target.id,
        banReason: "Sign-in block",
        banExpiresIn: 60 * 60,
      },
    });

    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email: targetRow.email, password: "Password123" },
    });
    // The plugin throws FORBIDDEN with code BANNED_USER; better-auth
    // surfaces this as a 403 since the throw originates in the
    // session.create.before hook.
    expect(signInRes.statusCode).toBe(403);
    const body = JSON.parse(signInRes.body);
    expect(JSON.stringify(body)).toMatch(/banned/i);
  });

  // ── Scenario 7 — expired bans self-clear on next sign-in ────────────────

  it("scenario 7: a ban whose expiry has passed is auto-cleared on the next sign-in attempt", async () => {
    const admin = await createSignedInAdmin(app);
    const target = await createSignedInUser(app);
    const targetRow = await prisma.user.findUniqueOrThrow({
      where: { id: target.id },
    });

    await app.inject({
      method: "POST",
      url: "/api/auth/admin/ban-user",
      cookies: admin.cookies,
      payload: {
        userId: target.id,
        banReason: "Will expire",
        banExpiresIn: 60 * 60,
      },
    });

    // Force-expire the ban by writing a past timestamp (the only way to
    // trigger the auto-clear branch without sleeping for an hour).
    await prisma.user.update({
      where: { id: target.id },
      data: { banExpiresAt: new Date(Date.now() - 60_000) },
    });

    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email: targetRow.email, password: "Password123" },
    });
    expect(signInRes.statusCode).toBe(200);

    const cleared = await prisma.user.findUniqueOrThrow({
      where: { id: target.id },
    });
    expect(cleared.banned).toBe(false);
    expect(cleared.banReason).toBeNull();
    expect(cleared.banExpiresAt).toBeNull();
  });

  // ── Scenario 8 — unban-user clears the flag ─────────────────────────────

  it("scenario 8: unban-user clears the banned flag and ban metadata", async () => {
    const admin = await createSignedInAdmin(app);
    const target = await createSignedInUser(app);

    await app.inject({
      method: "POST",
      url: "/api/auth/admin/ban-user",
      cookies: admin.cookies,
      payload: {
        userId: target.id,
        banReason: "Pre-unban",
        banExpiresIn: 60 * 60,
      },
    });

    const unbanRes = await app.inject({
      method: "POST",
      url: "/api/auth/admin/unban-user",
      cookies: admin.cookies,
      payload: { userId: target.id },
    });
    expect(unbanRes.statusCode).toBe(200);

    const unbanned = await prisma.user.findUniqueOrThrow({
      where: { id: target.id },
    });
    expect(unbanned.banned).toBe(false);
    expect(unbanned.banReason).toBeNull();
    expect(unbanned.banExpiresAt).toBeNull();
  });

  // ── Scenario 9 — impersonate-user issues a session with impersonatedBy ──

  it("scenario 9: impersonate-user creates an impersonation session and the JWT carries the target's claims", async () => {
    const admin = await createSignedInAdmin(app);
    const target = await createSignedInUser(app);

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/admin/impersonate-user",
      cookies: admin.cookies,
      payload: { userId: target.id },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.user?.id).toBe(target.id);

    // The plugin sets the session cookie to the impersonation session and
    // stashes the original admin session in a signed `admin_session`
    // cookie. The impersonatedBy field on BaSession is the admin's id.
    const impersonationSession = await prisma.session.findFirstOrThrow({
      where: { userId: target.id, impersonatedBy: admin.id },
    });
    expect(impersonationSession.impersonatedBy).toBe(admin.id);

    // Use the new cookie jar (folds admin_session + replaced session token).
    const newCookies = { ...admin.cookies, ...cookiesFromRes(res) };
    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: newCookies,
    });
    expect(tokenRes.statusCode).toBe(200);
    const { token } = JSON.parse(tokenRes.body);
    const claims = decodeJwtPayload(token);
    // sub should be the TARGET's id, not the admin's — the whole point of
    // impersonation.
    expect(claims.sub).toBe(target.id);
    expect(claims.isAdmin).toBe(false);
  });

  // ── Scenario 10 — impersonation session expiry → /token unauthorized ────

  it("scenario 10: an impersonation session with expiresAt in the past makes /token return 401", async () => {
    const admin = await createSignedInAdmin(app);
    const target = await createSignedInUser(app);

    const impRes = await app.inject({
      method: "POST",
      url: "/api/auth/admin/impersonate-user",
      cookies: admin.cookies,
      payload: { userId: target.id },
    });
    expect(impRes.statusCode).toBe(200);
    const newCookies = { ...admin.cookies, ...cookiesFromRes(impRes) };

    // Force-expire the impersonation session.
    await prisma.session.updateMany({
      where: { userId: target.id, impersonatedBy: admin.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: newCookies,
    });
    expect(tokenRes.statusCode).toBe(401);
  });

  // ── Scenario 11 — audit-hook regression for admin sign-ins ──────────────

  it("scenario 11: AUTH_LOGIN_SUCCESS audit row is still written for admin sign-ins (regression)", async () => {
    // This is a regression check — the admin plugin's session.create.before
    // hook must NOT short-circuit the auditHook's after-hook on /sign-in/email.
    const admin = await createSignedInAdmin(app);
    const audits = await prisma.organizationAuditLog.findMany({
      where: { event: "AUTH_LOGIN_SUCCESS", userId: admin.id },
    });
    expect(audits.length).toBeGreaterThanOrEqual(1);
    expect(audits[audits.length - 1]!.metadata).toMatchObject({
      method: "password",
      email: admin.email,
    });
  });

  // ── Scenario 12 — admin sign-in surfaces isAdmin=true in JWT ────────────

  it("scenario 12: an admin user's JWT has isAdmin=true after sign-in", async () => {
    const admin = await createSignedInAdmin(app);

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: admin.cookies,
    });
    expect(tokenRes.statusCode).toBe(200);
    const { token } = JSON.parse(tokenRes.body);
    const claims = decodeJwtPayload(token);
    expect(claims.sub).toBe(admin.id);
    expect(claims.email).toBe(admin.email);
    expect(claims.isAdmin).toBe(true);
  });
});
