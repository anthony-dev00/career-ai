/**
 * SCIM + OIDC lifecycle coverage.
 *
 * This is the tenant-access path schools care about: an IdP/SCIM admin
 * provisions a user, that user signs in through the same SSO provider,
 * then deprovisioning revokes future SSO access. The OIDC side uses the
 * local mock IdP harness, so no Okta/Microsoft network dependency is
 * needed to validate the platform contract.
 */
process.env.BETTER_AUTH_TRUSTED_ORIGINS =
  "http://127.0.0.1:35005";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { decodeJwt } from "jose";

import {
  createOrganization,
  createSsoConfig,
  getTestPrisma,
} from "@thorneai/test-utils";
import { buildApp } from "../../src/server";
import { startMockOidcIdp, type MockOidcServer } from "../helpers/mock-oidc-idp";

const prisma = getTestPrisma();
const CALLBACK_URL = "http://localhost:3000/dashboard";

function cookiesFromRes(res: LightMyRequestResponse): Record<string, string> {
  return Object.fromEntries(res.cookies.map((c) => [c.name, c.value]));
}

function buildCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function createSignedInOrgAdmin(
  app: FastifyInstance,
  organizationId: string,
) {
  const email = `scim-sso-admin-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@enterprise.test`;
  const signUp = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    payload: { email, password: "Password123", name: "SCIM SSO Admin" },
  });
  expect([200, 201]).toContain(signUp.statusCode);
  const userId = (JSON.parse(signUp.body) as { user: { id: string } }).user.id;
  await prisma.organizationMember.create({
    data: {
      organizationId,
      userId,
      role: "ORG_ADMIN",
      status: "ACTIVE",
      joinedAt: new Date(),
    },
  });
  return { userId, cookies: cookiesFromRes(signUp) };
}

async function generateOrgScimToken(
  app: FastifyInstance,
  cookies: Record<string, string>,
  providerId: string,
  organizationId: string,
) {
  const tokenRes = await app.inject({
    method: "POST",
    url: "/api/auth/scim/generate-token",
    payload: { providerId, organizationId },
    headers: { cookie: buildCookieHeader(cookies) },
  });
  expect([200, 201], tokenRes.body).toContain(tokenRes.statusCode);
  const body = JSON.parse(tokenRes.body) as { scimToken: string };
  expect(body.scimToken).toBeTruthy();
  return body.scimToken;
}

async function provisionScimUser(
  app: FastifyInstance,
  scimToken: string,
  email: string,
) {
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/scim/v2/Users",
    headers: {
      authorization: `Bearer ${scimToken}`,
      "content-type": "application/json",
    },
    payload: {
      schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
      userName: email,
      name: { givenName: "SCIM", familyName: "SSO" },
      emails: [{ value: email, primary: true }],
      active: true,
    },
  });
  expect([200, 201], res.body).toContain(res.statusCode);
  return JSON.parse(res.body) as { id: string; userName?: string };
}

async function completeOidcLogin(
  app: FastifyInstance,
  ssoId: string,
): Promise<LightMyRequestResponse> {
  const initiateRes = await app.inject({
    method: "POST",
    url: "/api/auth/sign-in/sso",
    payload: {
      providerId: ssoId,
      callbackURL: CALLBACK_URL,
      errorCallbackURL: CALLBACK_URL,
    },
  });
  expect(initiateRes.statusCode, initiateRes.body).toBe(200);
  const initiateBody = JSON.parse(initiateRes.body) as {
    url?: string;
    redirect?: boolean;
  };
  expect(initiateBody.redirect).toBe(true);
  expect(initiateBody.url).toBeTruthy();

  const idpRes = await fetch(initiateBody.url!, { redirect: "manual" });
  expect(idpRes.status).toBe(302);
  const callbackTarget = idpRes.headers.get("location");
  expect(callbackTarget).toBeTruthy();
  const callbackUrl = new URL(callbackTarget!);

  return app.inject({
    method: "GET",
    url: callbackUrl.pathname + callbackUrl.search,
    headers: { cookie: buildCookieHeader(cookiesFromRes(initiateRes)) },
  });
}

describe("SCIM-provisioned users sign in through invite-required OIDC", () => {
  let app: FastifyInstance;
  let idp: MockOidcServer;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
    idp = await startMockOidcIdp({
      port: 35_005,
      issuer: "http://127.0.0.1:35005",
      user: {
        sub: "scim-sso-user",
        email: "scim-sso-user@enterprise.test",
        name: "SCIM SSO User",
        emailVerified: true,
      },
    });
  });

  afterAll(async () => {
    await idp.close();
    await app.close();
  });

  it("allows SSO after SCIM provisioning and blocks SSO after SCIM deprovision", async () => {
    const email = `scim-sso-student-${Date.now()}@enterprise.test`;
    idp.setUser({
      sub: `scim-sso-student-${Date.now()}`,
      email,
      name: "SCIM SSO Student",
      emailVerified: true,
    });

    const org = createOrganization({
      name: "SCIM SSO Org",
      slug: `scim-sso-${Date.now()}`,
    });
    await prisma.organization.create({ data: org });
    const sso = createSsoConfig({
      organizationId: org.id,
      provider: "GOOGLE_OIDC",
      protocol: "OIDC",
      provisioningMode: "INVITE_REQUIRED",
      enabled: true,
      verifiedAt: new Date(),
      issuerUrl: idp.origin,
      oidcConfig: JSON.stringify({
        clientId: "scim-sso-client-id",
        clientSecret: "scim-sso-client-secret",
        issuer: idp.origin,
        pkce: true,
        scopes: ["openid", "email", "profile"],
      }),
      primaryDomain: "enterprise.test",
      defaultRole: "STUDENT",
    });
    await prisma.ssoConfig.create({ data: sso });

    const admin = await createSignedInOrgAdmin(app, org.id);
    const scimToken = await generateOrgScimToken(
      app,
      admin.cookies,
      sso.id,
      org.id,
    );
    const scimUser = await provisionScimUser(app, scimToken, email);

    const callbackRes = await completeOidcLogin(app, sso.id);
    expect(callbackRes.statusCode, callbackRes.body).toBe(302);
    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookiesFromRes(callbackRes),
    });
    expect(tokenRes.statusCode, tokenRes.body).toBe(200);
    const claims = decodeJwt(
      (JSON.parse(tokenRes.body) as { token: string }).token,
    );
    expect(claims.sub).toBe(scimUser.id);
    expect(claims.organizationId).toBe(org.id);
    expect(claims.organizationRole).toBe("STUDENT");

    const member = await prisma.organizationMember.findFirst({
      where: { organizationId: org.id, userId: scimUser.id },
    });
    expect(member?.provisionedBy).toBe("SCIM");

    const deleteRes = await app.inject({
      method: "DELETE",
      url: `/api/auth/scim/v2/Users/${scimUser.id}`,
      headers: { authorization: `Bearer ${scimToken}` },
    });
    expect(deleteRes.statusCode).toBe(204);
    await expect(
      prisma.user.findUnique({ where: { id: scimUser.id } }),
    ).resolves.toBeNull();

    const blockedRes = await completeOidcLogin(app, sso.id);
    expect(blockedRes.statusCode, blockedRes.body).toBe(403);
    expect(blockedRes.body).toContain("SSO_INVITE_REQUIRED");
    await expect(
      prisma.user.findUnique({ where: { email } }),
    ).resolves.toBeNull();
    await expect(
      prisma.organizationMember.findFirst({
        where: { organizationId: org.id, user: { email } },
      }),
    ).resolves.toBeNull();
  });
});
