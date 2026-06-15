/**
 * Phase 8.4 — SCIM deprovision cascade-revoke.
 *
 * Drives a full provision → sign-in → deprovision lifecycle to assert that
 * deleting a SCIM-managed user via DELETE /api/auth/scim/v2/Users/:id
 * cascades through to:
 *   - The User row (better-auth's `internalAdapter.deleteUser` removes it)
 *   - Any active Sessions for that user (so existing browser cookies stop
 *     authenticating)
 *   - An OrganizationAuditLog row of event=USER_DEPROVISIONED
 *
 * Findings (April 2026):
 *   - User row deletion: works (better-auth's internalAdapter.deleteUser
 *     removes it).
 *   - Session cascade: WORKS, but at the application layer — better-auth's
 *     internalAdapter.deleteUser explicitly DELETEs Sessions by userId
 *     before removing the user row. Session.userId has no Prisma
 *     onDelete: Cascade, so this safety hinges on that runtime behavior.
 *     A test guard locks it down.
 *   - USER_DEPROVISIONED audit emit: WORKS as of Phase 9. The audit-hook
 *     plugin matches DELETE on /scim/v2/Users/:userId and emits via
 *     emitAuditEvent({ event: "USER_DEPROVISIONED", ... }) with the
 *     deleted user as the target and the SCIM token's owner as actor.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";

import { getTestPrisma } from "@thorneai/test-utils";
import { buildApp } from "../../src/server";

const prisma = getTestPrisma();

function cookiesFromRes(res: {
  cookies: Array<{ name: string; value: string }>;
}): Record<string, string> {
  return Object.fromEntries(res.cookies.map((c) => [c.name, c.value]));
}

function buildCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function createSignedInAdmin(
  app: FastifyInstance,
): Promise<{ id: string; cookies: Record<string, string> }> {
  const email = `scim-deprovision-admin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@enterprise.test`;
  const signUp = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    payload: { email, password: "Password123", name: "SCIM Admin" },
  });
  expect([200, 201]).toContain(signUp.statusCode);
  const id = (JSON.parse(signUp.body) as { user: { id: string } }).user.id;

  // Promote to workspace admin so /scim/generate-token (without an
  // organizationId scope) is allowed.
  await prisma.user.update({
    where: { id },
    data: { role: "admin", adminRole: "ADMIN" },
  });

  const signIn = await app.inject({
    method: "POST",
    url: "/api/auth/sign-in/email",
    payload: { email, password: "Password123" },
  });
  expect(signIn.statusCode).toBe(200);
  return { id, cookies: cookiesFromRes(signIn) };
}

async function generateScimToken(
  app: FastifyInstance,
  admin: { cookies: Record<string, string> },
): Promise<string> {
  const providerId = `prov-deprovision-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tokenRes = await app.inject({
    method: "POST",
    url: "/api/auth/scim/generate-token",
    payload: { providerId },
    headers: { cookie: buildCookieHeader(admin.cookies) },
  });
  expect([200, 201]).toContain(tokenRes.statusCode);
  const { scimToken } = JSON.parse(tokenRes.body) as { scimToken: string };
  expect(scimToken).toBeTruthy();
  return scimToken;
}

interface SCIMUserResource {
  id: string;
  userName?: string;
  emails?: Array<{ value: string; primary?: boolean }>;
}

async function provisionScimUser(
  app: FastifyInstance,
  scimToken: string,
  email: string,
): Promise<SCIMUserResource> {
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/scim/v2/Users",
    headers: {
      authorization: `Bearer ${scimToken}`,
      // Fastify rejects unknown content-types with 415; the betterAuth
      // mount accepts plain `application/json` for the SCIM body shape.
      "content-type": "application/json",
    },
    payload: {
      schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
      userName: email,
      name: { givenName: "SCIM", familyName: "Provisioned" },
      emails: [{ value: email, primary: true }],
      active: true,
    },
  });
  expect(
    [200, 201].includes(res.statusCode),
    `provision returned ${res.statusCode}: ${res.body}`,
  ).toBe(true);
  return JSON.parse(res.body) as SCIMUserResource;
}

describe("SCIM deprovision cascade-revoke (integration)", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("provisions a user via SCIM POST", async () => {
    const admin = await createSignedInAdmin(app);
    const scimToken = await generateScimToken(app, admin);
    const email = `scim-target-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@enterprise.test`;

    const resource = await provisionScimUser(app, scimToken, email);
    expect(resource.id).toBeTruthy();

    // The User row must exist after provisioning.
    const userRow = await prisma.user.findUnique({ where: { id: resource.id } });
    expect(userRow).toBeTruthy();
    expect(userRow?.email).toBe(email);
  });

  it("deletes the user via SCIM DELETE → User row is gone", async () => {
    const admin = await createSignedInAdmin(app);
    const scimToken = await generateScimToken(app, admin);
    const email = `scim-delete-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@enterprise.test`;
    const resource = await provisionScimUser(app, scimToken, email);

    const deleteRes = await app.inject({
      method: "DELETE",
      url: `/api/auth/scim/v2/Users/${resource.id}`,
      headers: { authorization: `Bearer ${scimToken}` },
    });
    expect(deleteRes.statusCode).toBe(204);

    const userRow = await prisma.user.findUnique({ where: { id: resource.id } });
    expect(userRow).toBeNull();
  });

  // Sessions DO cascade-revoke on SCIM delete: better-auth's
  // internalAdapter.deleteUser explicitly DELETEs from the session table
  // by userId before removing the user row (see
  // node_modules/better-auth/dist/db/internal-adapter.mjs `deleteUser`).
  // Session.userId is a bare string (no Prisma onDelete: Cascade), but
  // the deletion is enforced at the application layer.
  it(
    "DELETE /scim/v2/Users/:id cascade-revokes active Sessions",
    async () => {
      const admin = await createSignedInAdmin(app);
      const scimToken = await generateScimToken(app, admin);
      const email = `scim-session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@enterprise.test`;
      const resource = await provisionScimUser(app, scimToken, email);

      // Seed a Session row directly. This mirrors the user signing in once
      // (post-provision, pre-deprovision). better-auth would normally write
      // this on /sign-in/email, but SCIM-only users have no password — so
      // a direct insert is faithful to the production state we're
      // protecting against (orphan sessions).
      await prisma.session.create({
        data: {
          id: `sess-${resource.id}-${Date.now()}`,
          token: `tok-${resource.id}-${Date.now()}`,
          userId: resource.id,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });

      const deleteRes = await app.inject({
        method: "DELETE",
        url: `/api/auth/scim/v2/Users/${resource.id}`,
        headers: { authorization: `Bearer ${scimToken}` },
      });
      expect(deleteRes.statusCode).toBe(204);

      // The session row MUST be gone. Currently isn't.
      const orphanSessions = await prisma.session.findMany({
        where: { userId: resource.id },
      });
      expect(
        orphanSessions.length,
        "expected SCIM delete to cascade-revoke active sessions",
      ).toBe(0);
    },
  );

  // Phase 9 product fix: the audit-hook plugin now intercepts the SCIM
  // DELETE on /scim/v2/Users/:userId and emits USER_DEPROVISIONED with
  // the deleted user as the target and the SCIM token's owner as actor.
  // This test locks down that behavior so the audit UI's "deprovisioned"
  // filter has data again.
  it("DELETE /scim/v2/Users/:id emits USER_DEPROVISIONED audit row", async () => {
    const admin = await createSignedInAdmin(app);
    const scimToken = await generateScimToken(app, admin);
    const email = `scim-audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@enterprise.test`;
    const resource = await provisionScimUser(app, scimToken, email);

    const deleteRes = await app.inject({
      method: "DELETE",
      url: `/api/auth/scim/v2/Users/${resource.id}`,
      headers: { authorization: `Bearer ${scimToken}` },
    });
    expect(deleteRes.statusCode).toBe(204);

    const auditRow = await prisma.organizationAuditLog.findFirst({
      where: { event: "USER_DEPROVISIONED", targetUserId: resource.id },
    });
    expect(
      auditRow,
      "expected USER_DEPROVISIONED audit row after SCIM DELETE",
    ).toBeTruthy();
    expect(auditRow?.actorId).toBe(admin.id);
  });
});
