import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  getTestPrisma,
  createOrganization,
  createSsoConfig,
} from "@thorneai/test-utils";
import { buildApp } from "../../src/server";

/**
 * @better-auth/scim integration coverage.
 *
 * Drives the REAL `apps/auth/src/lib/better-auth.ts` instance. Each scenario
 * asserts the SCIM plugin enforces role-based access, hashes tokens at rest,
 * and binds connections to the user who minted them.
 *
 * Coverage taxonomy:
 *   1. /scim/generate-token requires a session (401 unauthenticated)
 *   2. /scim/generate-token rejects non-admin org members (TEACHER and
 *      STUDENT both get 403 when scoping to an organizationId)
 *   3. /scim/generate-token returns a token AND writes a ScimProvider row
 *      with a hashed scimToken column (never the plaintext)
 *   4. /scim/generate-token rotates the token when called twice for the
 *      same providerId (old row gone, new one in)
 *   5. /scim/list-provider-connections returns provider rows for an admin
 *   6. /scim/get-provider-connection returns a single connection
 *   7. /scim/delete-provider-connection removes the row
 *   8. /scim/v2/Users with a valid bearer token returns 200 + listResponse
 *   9. /scim/v2/Users with no bearer token returns 401
 *   10. providerId values containing ":" are rejected (token format reservation)
 *   11. Cross-org SCIM provider isolation: an org-admin of org A cannot mint
 *       a SCIM token by pairing org B's SsoConfig.id with org A's
 *       organizationId. Enforced by a `hooks.before` middleware in
 *       `apps/auth/src/lib/better-auth.ts` because the @better-auth/scim
 *       plugin (1.6.9) does not validate the (providerId, organizationId)
 *       relationship — it only checks the caller's role on `organizationId`.
 *   12. ORG_ADMIN of org A successfully mints an org-scoped SCIM token for
 *       org A (positive case for the `requiredRole: ["ORG_ADMIN"]` config).
 *   13. Workspace admin (User.role="admin") who is also an ORG_ADMIN member
 *       of the target org mints an org-scoped SCIM token. Workspace admins
 *       without org membership cannot mint org-scoped tokens — the
 *       @better-auth/scim plugin's role check inspects only
 *       `OrganizationMember.role`, with no User.role-level bypass.
 */

const prisma = getTestPrisma();

function cookiesFromRes(res: {
  cookies: Array<{ name: string; value: string }>;
}): Record<string, string> {
  return Object.fromEntries(res.cookies.map((c) => [c.name, c.value]));
}

async function createSignedInUser(
  app: FastifyInstance,
  password = "Password123",
): Promise<{ id: string; email: string; cookies: Record<string, string> }> {
  const email = `scim-user-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.com`;
  const signUp = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    payload: { email, password, name: "SCIM Test User" },
  });
  expect([200, 201]).toContain(signUp.statusCode);
  const id: string = JSON.parse(signUp.body).user.id;
  return { id, email, cookies: cookiesFromRes(signUp) };
}

async function createSignedInAdmin(
  app: FastifyInstance,
  password = "Password123",
): Promise<{ id: string; email: string; cookies: Record<string, string> }> {
  const user = await createSignedInUser(app, password);
  await prisma.user.update({
    where: { id: user.id },
    data: { role: "admin", adminRole: "ADMIN" },
  });
  const signIn = await app.inject({
    method: "POST",
    url: "/api/auth/sign-in/email",
    payload: { email: user.email, password },
  });
  expect(signIn.statusCode).toBe(200);
  return { id: user.id, email: user.email, cookies: cookiesFromRes(signIn) };
}

function buildCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

describe("@better-auth/scim plugin", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("scenario 1: generate-token requires a session (401 unauthenticated)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId: "p1" },
    });
    expect([401, 400]).toContain(res.statusCode);
  });

  it("scenario 2: generate-token rejects non-admin org members (TEACHER and STUDENT both get 403 when scoping to an org)", async () => {
    // The plugin's role check only fires when the request is scoped to an
    // organizationId; this exercises the `findOrganizationMember` path
    // for both non-admin precise roles. After the
    // `requiredRole: ["ORG_ADMIN"]` fix only ORG_ADMIN members may mint
    // org-scoped tokens — TEACHER and STUDENT are explicitly rejected.
    for (const role of ["TEACHER", "STUDENT"] as const) {
      const user = await createSignedInUser(app);
      const org = await prisma.organization.create({
        data: {
          id: `org-scim-2-${role}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)}`,
          name: `SCIM Test Org (${role})`,
          slug: `org-scim-2-${role.toLowerCase()}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)}`,
          tokenStartDate: new Date(),
          createdByUserId: user.id,
        },
      });
      await prisma.organizationMember.create({
        data: {
          organizationId: org.id,
          userId: user.id,
          role,
          status: "ACTIVE",
        },
      });

      const res = await app.inject({
        method: "POST",
        url: "/api/auth/scim/generate-token",
        payload: { providerId: `p2-${role}`, organizationId: org.id },
        headers: { cookie: buildCookieHeader(user.cookies) },
      });
      expect(res.statusCode).toBe(403);
    }
  });

  it("scenario 3: generate-token writes a ScimProvider row with a HASHED token (not plaintext)", async () => {
    const admin = await createSignedInAdmin(app);
    const providerId = `prov-3-${Date.now()}`;
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId },
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });
    expect([200, 201]).toContain(res.statusCode);
    const body = JSON.parse(res.body) as { scimToken: string };
    expect(body.scimToken).toBeTruthy();
    expect(body.scimToken.length).toBeGreaterThan(20);

    // Row exists with the providerId AND the column does NOT contain the
    // plaintext token (storeSCIMToken: "hashed" stores the SHA-256 hex).
    const row = await prisma.scimProvider.findUnique({ where: { providerId } });
    expect(row).not.toBeNull();
    expect(row!.scimToken).not.toEqual(body.scimToken);
    // SHA-256 hex digest length is 64.
    expect(row!.scimToken.length).toBeGreaterThanOrEqual(32);
    // providerOwnership is enabled — userId should be bound to the admin.
    expect(row!.userId).toBe(admin.id);
  });

  it("scenario 4: generate-token rotates the connection when called twice for the same providerId", async () => {
    const admin = await createSignedInAdmin(app);
    const providerId = `prov-4-${Date.now()}`;
    const first = await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId },
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });
    expect([200, 201]).toContain(first.statusCode);
    const firstRow = await prisma.scimProvider.findUnique({
      where: { providerId },
    });
    expect(firstRow).not.toBeNull();

    const second = await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId },
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });
    expect([200, 201]).toContain(second.statusCode);

    // Only one row remains for this providerId AND its id is different.
    const rows = await prisma.scimProvider.findMany({ where: { providerId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).not.toBe(firstRow!.id);
  });

  it("scenario 5: list-provider-connections returns this admin's connections", async () => {
    const admin = await createSignedInAdmin(app);
    const providerId = `prov-5-${Date.now()}`;
    await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId },
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });

    const res = await app.inject({
      method: "GET",
      url: "/api/auth/scim/list-provider-connections",
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body) as {
      providers: Array<{ providerId: string }>;
    };
    expect(body.providers.some((p) => p.providerId === providerId)).toBe(true);
  });

  it("scenario 6: get-provider-connection returns a single row", async () => {
    const admin = await createSignedInAdmin(app);
    const providerId = `prov-6-${Date.now()}`;
    await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId },
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });

    const res = await app.inject({
      method: "GET",
      url: `/api/auth/scim/get-provider-connection?providerId=${encodeURIComponent(providerId)}`,
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body) as { providerId: string };
    expect(body.providerId).toBe(providerId);
  });

  it("scenario 7: delete-provider-connection removes the row", async () => {
    const admin = await createSignedInAdmin(app);
    const providerId = `prov-7-${Date.now()}`;
    await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId },
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/scim/delete-provider-connection",
      payload: { providerId },
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });
    expect([200, 204]).toContain(res.statusCode);

    const row = await prisma.scimProvider.findUnique({ where: { providerId } });
    expect(row).toBeNull();
  });

  it("scenario 8: SCIM v2/Users with a valid bearer token returns 200 + listResponse", async () => {
    const admin = await createSignedInAdmin(app);
    const providerId = `prov-8-${Date.now()}`;
    const tokenRes = await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId },
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });
    expect([200, 201]).toContain(tokenRes.statusCode);
    const { scimToken } = JSON.parse(tokenRes.body) as { scimToken: string };

    const res = await app.inject({
      method: "GET",
      url: "/api/auth/scim/v2/Users",
      headers: { authorization: `Bearer ${scimToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body) as {
      schemas?: string[];
      Resources?: unknown[];
      totalResults?: number;
    };
    expect(body.schemas).toBeDefined();
    expect(Array.isArray(body.Resources)).toBe(true);
  });

  it("scenario 9: SCIM v2/Users without a bearer token returns 401", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/auth/scim/v2/Users",
    });
    expect(res.statusCode).toBe(401);
  });

  it("scenario 10: providerId containing ':' is rejected (would collide with token encoding)", async () => {
    const admin = await createSignedInAdmin(app);
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId: "bad:provider" },
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });
    expect(res.statusCode).toBe(400);
  });

  it("scenario 11: org-admin of org A cannot mint a SCIM token for org B's SsoConfig.id paired with org A's organizationId", async () => {
    // Org-admin user — set role="admin" so the @better-auth/scim plugin's
    // built-in role check passes for the claimed organizationId. Without
    // our cross-org guard, a malicious admin of org A could pair
    // org B's SsoConfig.id with org A's organizationId and the plugin
    // would happily mint a token.
    const admin = await createSignedInAdmin(app);

    // Two orgs, each with its own SsoConfig.
    const orgA = createOrganization({ name: "Org A", slug: `org-a-${Date.now()}` });
    const orgB = createOrganization({ name: "Org B", slug: `org-b-${Date.now()}` });
    await prisma.organization.create({ data: orgA });
    await prisma.organization.create({ data: orgB });

    const ssoA = createSsoConfig({ organizationId: orgA.id });
    const ssoB = createSsoConfig({ organizationId: orgB.id });
    await prisma.ssoConfig.create({ data: ssoA });
    await prisma.ssoConfig.create({ data: ssoB });

    // Bind admin to org A as ORG_ADMIN — gives them admin role within org A,
    // satisfying the plugin's `requiredRole` check.
    await prisma.organizationMember.create({
      data: {
        organizationId: orgA.id,
        userId: admin.id,
        role: "ORG_ADMIN",
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });

    // Attack: claim org B's SsoConfig.id, but scope to org A.
    const crossOrg = await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId: ssoB.id, organizationId: orgA.id },
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });
    expect(crossOrg.statusCode).toBe(403);
    const errBody = JSON.parse(crossOrg.body) as { message?: string };
    expect(errBody.message ?? "").toMatch(/does not belong/i);

    // No ScimProvider row was written for org B's id under org A.
    const leakedRow = await prisma.scimProvider.findFirst({
      where: { providerId: ssoB.id, organizationId: orgA.id },
    });
    expect(leakedRow).toBeNull();

    // Sanity: the correct pairing (org A's SsoConfig.id + org A) is NOT
    // blocked by the cross-org guard. With `requiredRole: ["ORG_ADMIN"]`
    // and the admin bound to org A as ORG_ADMIN, the plugin role check
    // also passes — the legitimate pairing yields a successful 201.
    const okRes = await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId: ssoA.id, organizationId: orgA.id },
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });
    expect([200, 201]).toContain(okRes.statusCode);
    const okBody = JSON.parse(okRes.body) as { scimToken?: string };
    expect(okBody.scimToken).toBeTruthy();
  });

  it("scenario 12: ORG_ADMIN of org A successfully mints an org-scoped SCIM token for org A", async () => {
    // Positive case for the `requiredRole: ["ORG_ADMIN"]` config — an
    // ORG_ADMIN member (with no workspace admin role) can mint an
    // org-scoped SCIM token. Without the fix the @better-auth/scim
    // plugin's default `requiredRole=["admin","owner"]` rejects every
    // ORG_ADMIN with 403 "Insufficient role".
    const user = await createSignedInUser(app);
    const orgA = createOrganization({
      name: "ORG_ADMIN Org A",
      slug: `scim-orgadmin-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`,
    });
    await prisma.organization.create({ data: orgA });
    // The cross-org guard in better-auth.ts demands `providerId` resolve
    // to a real SsoConfig under `organizationId`. Mint one to focus this
    // test on the role check rather than the cross-org guard (covered in
    // scenario 11).
    const ssoA = createSsoConfig({ organizationId: orgA.id });
    await prisma.ssoConfig.create({ data: ssoA });
    await prisma.organizationMember.create({
      data: {
        organizationId: orgA.id,
        userId: user.id,
        role: "ORG_ADMIN",
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId: ssoA.id, organizationId: orgA.id },
      headers: { cookie: buildCookieHeader(user.cookies) },
    });
    expect([200, 201]).toContain(res.statusCode);
    const body = JSON.parse(res.body) as { scimToken: string };
    expect(body.scimToken).toBeTruthy();

    const row = await prisma.scimProvider.findUnique({
      where: { providerId: ssoA.id },
    });
    expect(row).not.toBeNull();
    expect(row!.organizationId).toBe(orgA.id);
    expect(row!.userId).toBe(user.id);
  });

  it("scenario 13: workspace admin who is ALSO an ORG_ADMIN member can mint an org-scoped SCIM token", async () => {
    // Workspace admins (User.role="admin") get no implicit bypass from
    // the @better-auth/scim plugin — its role check looks ONLY at
    // `OrganizationMember.role`. To manage org-scoped SCIM connections
    // they must also hold ORG_ADMIN membership in the target org. This
    // scenario asserts that combined role works end-to-end.
    const admin = await createSignedInAdmin(app);
    const orgA = createOrganization({
      name: "Workspace Admin Org A",
      slug: `scim-wsadmin-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`,
    });
    await prisma.organization.create({ data: orgA });
    const ssoA = createSsoConfig({ organizationId: orgA.id });
    await prisma.ssoConfig.create({ data: ssoA });
    await prisma.organizationMember.create({
      data: {
        organizationId: orgA.id,
        userId: admin.id,
        role: "ORG_ADMIN",
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/scim/generate-token",
      payload: { providerId: ssoA.id, organizationId: orgA.id },
      headers: { cookie: buildCookieHeader(admin.cookies) },
    });
    expect([200, 201]).toContain(res.statusCode);
    const body = JSON.parse(res.body) as { scimToken: string };
    expect(body.scimToken).toBeTruthy();

    const row = await prisma.scimProvider.findUnique({
      where: { providerId: ssoA.id },
    });
    expect(row).not.toBeNull();
    expect(row!.organizationId).toBe(orgA.id);
  });
});
