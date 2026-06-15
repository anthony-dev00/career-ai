import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  getTestPrisma,
  createOrganization,
  createSsoConfig,
} from "@thorneai/test-utils";
import { makeEphemeralAuth } from "../../../helpers/make-ephemeral-auth";
import { breakGlass } from "../../../../src/plugins/ba/break-glass/index";

const prisma = getTestPrisma();

/**
 * Integration tests for the break-glass plugin.
 *
 * Builds an ephemeral better-auth instance with only emailAndPassword +
 * breakGlass so these assertions are specific to the plugin and not
 * entangled with JWT/organization-plugin side-effects. The main auth
 * instance does NOT wire this plugin yet — that's Task 5F.
 */

/** Call the better-auth handler's sign-in endpoint and return the Response. */
async function signIn(
  auth: ReturnType<typeof makeEphemeralAuth>,
  email: string,
  password: string,
): Promise<Response> {
  return auth.handler(
    new Request("http://localhost:4000/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "203.0.113.5",
        "user-agent": "break-glass-test/1.0",
      },
      body: JSON.stringify({ email, password }),
    }),
  );
}

/** Sign up a user through the handler so the password hash format matches. */
async function signUp(
  auth: ReturnType<typeof makeEphemeralAuth>,
  email: string,
  password: string,
  name = "Break Glass Test",
): Promise<string> {
  const res = await auth.handler(
    new Request("http://localhost:4000/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, name }),
    }),
  );
  expect([200, 201]).toContain(res.status);
  const body = (await res.json()) as { user?: { id: string } };
  expect(body.user?.id).toBeTruthy();
  return body.user!.id;
}

async function seedOrgWithSso(overrides: {
  enforceSSO: boolean;
  passwordFallback: boolean;
  breakGlassActiveUntil: Date | null;
  enabled?: boolean;
}): Promise<{ orgId: string }> {
  const org = createOrganization();
  await prisma.organization.create({ data: org });
  const sso = createSsoConfig({
    organizationId: org.id,
    enforceSSO: overrides.enforceSSO,
    passwordFallback: overrides.passwordFallback,
    breakGlassActiveUntil: overrides.breakGlassActiveUntil,
    enabled: overrides.enabled ?? true,
  });
  await prisma.ssoConfig.create({ data: sso });
  return { orgId: org.id };
}

async function attachMembership(
  userId: string,
  orgId: string,
  status: "ACTIVE" | "INVITED" | "REMOVED" = "ACTIVE",
): Promise<void> {
  await prisma.organizationMember.create({
    data: {
      organizationId: orgId,
      userId,
      status,
      role: "STUDENT",
      joinedAt: status === "ACTIVE" ? new Date() : null,
    },
  });
}

describe("ba/break-glass plugin (integration)", () => {
  let auth: ReturnType<typeof makeEphemeralAuth>;

  beforeAll(() => {
    auth = makeEphemeralAuth([breakGlass()]);
  });

  afterAll(async () => {
    // The ephemeral auth has no stateful resources to tear down; Prisma is
    // closed by the global test-utils teardown.
  });

  it("scenario 1: user with no organization memberships signs in → allowed (no-op)", async () => {
    const email = `no-memberships-${Date.now()}@example.com`;
    await signUp(auth, email, "Password123");

    const res = await signIn(auth, email, "Password123");
    expect(res.status).toBe(200);

    // Path B test isolation: scope to this test's email — accumulated
    // PASSWORD_LOGIN_BLOCKED rows from scenario 5/7 in earlier runs
    // would otherwise inflate the global count.
    const audits = await prisma.organizationAuditLog.findMany({
      where: {
        event: "PASSWORD_LOGIN_BLOCKED",
        metadata: { path: ["email"], equals: email },
      },
    });
    expect(audits).toHaveLength(0);
  });

  it("scenario 2: user's org has no SsoConfig → allowed", async () => {
    const org = createOrganization();
    await prisma.organization.create({ data: org });

    const email = `no-sso-config-${Date.now()}@example.com`;
    const userId = await signUp(auth, email, "Password123");
    await attachMembership(userId, org.id);

    const res = await signIn(auth, email, "Password123");
    expect(res.status).toBe(200);

    const audits = await prisma.organizationAuditLog.findMany({
      where: { userId, event: "PASSWORD_LOGIN_BLOCKED" },
    });
    expect(audits).toHaveLength(0);
  });

  it("scenario 3: enforceSSO=false → allowed, no audit entry", async () => {
    const { orgId } = await seedOrgWithSso({
      enforceSSO: false,
      passwordFallback: true,
      breakGlassActiveUntil: null,
    });

    const email = `enforce-off-${Date.now()}@example.com`;
    const userId = await signUp(auth, email, "Password123");
    await attachMembership(userId, orgId);

    const res = await signIn(auth, email, "Password123");
    expect(res.status).toBe(200);

    const audits = await prisma.organizationAuditLog.findMany({
      where: { userId, event: "PASSWORD_LOGIN_BLOCKED" },
    });
    expect(audits).toHaveLength(0);
  });

  it("scenario 4: enforceSSO=true, passwordFallback=true → allowed (fallback overrides)", async () => {
    const { orgId } = await seedOrgWithSso({
      enforceSSO: true,
      passwordFallback: true,
      breakGlassActiveUntil: null,
    });

    const email = `fallback-on-${Date.now()}@example.com`;
    const userId = await signUp(auth, email, "Password123");
    await attachMembership(userId, orgId);

    const res = await signIn(auth, email, "Password123");
    expect(res.status).toBe(200);

    const audits = await prisma.organizationAuditLog.findMany({
      where: { userId, event: "PASSWORD_LOGIN_BLOCKED" },
    });
    expect(audits).toHaveLength(0);
  });

  it("scenario 5: enforceSSO=true + passwordFallback=false + no break-glass → rejected + audit row", async () => {
    const { orgId } = await seedOrgWithSso({
      enforceSSO: true,
      passwordFallback: false,
      breakGlassActiveUntil: null,
    });

    const email = `strict-${Date.now()}@example.com`;
    const userId = await signUp(auth, email, "Password123");
    await attachMembership(userId, orgId);

    const res = await signIn(auth, email, "Password123");
    expect(res.status).toBe(403);
    const body = (await res.json()) as { code?: string; message?: string };
    expect(body.code).toBe("SSO_REQUIRED");
    expect(body.message).toMatch(/SSO/i);

    const audits = await prisma.organizationAuditLog.findMany({
      where: { userId, event: "PASSWORD_LOGIN_BLOCKED" },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]!.organizationId).toBe(orgId);
    expect(audits[0]!.actorType).toBe("USER");
    expect(audits[0]!.actorId).toBe(userId);
    expect(audits[0]!.ipAddress).toBe("203.0.113.5");
    expect(audits[0]!.userAgent).toBe("break-glass-test/1.0");
    expect(audits[0]!.metadata).toMatchObject({
      reason: "sso_required",
    });
  });

  it("scenario 6: enforceSSO=true + passwordFallback=false + break-glass in FUTURE → allowed + BREAK_GLASS_USED row", async () => {
    const future = new Date(Date.now() + 60 * 60 * 1000); // +1h
    const { orgId } = await seedOrgWithSso({
      enforceSSO: true,
      passwordFallback: false,
      breakGlassActiveUntil: future,
    });

    const email = `bg-open-${Date.now()}@example.com`;
    const userId = await signUp(auth, email, "Password123");
    await attachMembership(userId, orgId);

    const res = await signIn(auth, email, "Password123");
    // Break-glass window is open — password sign-in succeeds.
    expect(res.status).toBe(200);

    // No rejection audit when login is allowed.
    const rejections = await prisma.organizationAuditLog.findMany({
      where: { userId, event: "PASSWORD_LOGIN_BLOCKED" },
    });
    expect(rejections).toHaveLength(0);

    // But a BREAK_GLASS_USED row IS written, so admins can see who got in
    // during an exceptional window and reconcile after the fact.
    const breakGlass = await prisma.organizationAuditLog.findMany({
      where: { userId, event: "BREAK_GLASS_USED" },
    });
    expect(breakGlass).toHaveLength(1);
    expect(breakGlass[0]!.organizationId).toBe(orgId);
    expect(breakGlass[0]!.actorType).toBe("USER");
    expect(breakGlass[0]!.actorId).toBe(userId);
    expect(breakGlass[0]!.ipAddress).toBe("203.0.113.5");
    expect(breakGlass[0]!.userAgent).toBe("break-glass-test/1.0");
    expect(breakGlass[0]!.metadata).toMatchObject({
      email: email.toLowerCase(),
      ipAddress: "203.0.113.5",
      userAgent: "break-glass-test/1.0",
      organizationId: orgId,
      breakGlassExpiresAt: future.toISOString(),
    });
  });

  it("scenario 7: enforceSSO=true + passwordFallback=false + break-glass YESTERDAY → rejected", async () => {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const { orgId } = await seedOrgWithSso({
      enforceSSO: true,
      passwordFallback: false,
      breakGlassActiveUntil: yesterday,
    });

    const email = `bg-expired-${Date.now()}@example.com`;
    const userId = await signUp(auth, email, "Password123");
    await attachMembership(userId, orgId);

    const res = await signIn(auth, email, "Password123");
    expect(res.status).toBe(403);
    const body = (await res.json()) as { code?: string };
    expect(body.code).toBe("SSO_REQUIRED");

    const audits = await prisma.organizationAuditLog.findMany({
      where: { userId, event: "PASSWORD_LOGIN_BLOCKED" },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]!.organizationId).toBe(orgId);
  });

  it("scenario 8: non-existent email → allowed (no user-existence leak, no audit row)", async () => {
    const email = `never-signed-up-${Date.now()}@example.com`;

    const res = await signIn(auth, email, "Password123");
    // The ephemeral better-auth instance will still reject for "user not
    // found" — status depends on better-auth's own flow (401). The key
    // assertion is our hook does NOT interfere and does NOT write an audit
    // row (either of which would leak that we looked up this email).
    expect([401, 400]).toContain(res.status);

    // Path B test isolation: scope to this test's email so accumulated
    // PASSWORD_LOGIN_BLOCKED rows from other tests don't bleed in.
    const audits = await prisma.organizationAuditLog.findMany({
      where: {
        event: "PASSWORD_LOGIN_BLOCKED",
        metadata: { path: ["email"], equals: email },
      },
    });
    expect(audits).toHaveLength(0);
  });

  it("scenario 9: user with TWO memberships (one enforced, one not) → still blocked", async () => {
    const { orgId: enforcedOrgId } = await seedOrgWithSso({
      enforceSSO: true,
      passwordFallback: false,
      breakGlassActiveUntil: null,
    });
    // A second org with NO sso config at all — membership is fine,
    // password auth on its own would succeed.
    const secondOrg = createOrganization();
    await prisma.organization.create({ data: secondOrg });

    const email = `double-member-${Date.now()}@example.com`;
    const userId = await signUp(auth, email, "Password123");
    await attachMembership(userId, enforcedOrgId);
    await attachMembership(userId, secondOrg.id);

    const res = await signIn(auth, email, "Password123");
    // The enforced org "wins" — we can't let password auth through because
    // a subsequent set-active could hit the locked org on the same session.
    expect(res.status).toBe(403);
    const body = (await res.json()) as { code?: string };
    expect(body.code).toBe("SSO_REQUIRED");

    const audits = await prisma.organizationAuditLog.findMany({
      where: { userId, event: "PASSWORD_LOGIN_BLOCKED" },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]!.organizationId).toBe(enforcedOrgId);
  });

  it("scenario 10: user is INVITED (not ACTIVE) in an enforced org → allowed", async () => {
    const { orgId } = await seedOrgWithSso({
      enforceSSO: true,
      passwordFallback: false,
      breakGlassActiveUntil: null,
    });

    const email = `invited-${Date.now()}@example.com`;
    const userId = await signUp(auth, email, "Password123");
    await attachMembership(userId, orgId, "INVITED");

    const res = await signIn(auth, email, "Password123");
    // Invited members haven't accepted the org — policy only starts at
    // ACTIVE membership. Consistent with the JWT-claim gate in
    // organization-plugin.test.ts ("INVITED → null org role").
    expect(res.status).toBe(200);

    const audits = await prisma.organizationAuditLog.findMany({
      where: { userId, event: "PASSWORD_LOGIN_BLOCKED" },
    });
    expect(audits).toHaveLength(0);
  });
});
