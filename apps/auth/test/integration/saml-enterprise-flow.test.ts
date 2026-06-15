import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { decodeJwt } from "jose";
import {
  createOrganizationMember,
  createOrganization,
  createSsoConfig,
  createUserInvite,
  getTestPrisma,
} from "@thorneai/test-utils";
import { buildApp } from "../../src/server";
import {
  TEST_IDP_SSO_URL,
  buildSamlConfig,
  createSignedSamlResponse,
} from "../helpers/saml-idp";

const prisma = getTestPrisma();
const AUTH_BASE_URL = "http://localhost:4000";
const CALLBACK_URL = "http://localhost:3000/dashboard";

function cookiesFromRes(res: LightMyRequestResponse): Record<string, string> {
  return Object.fromEntries(res.cookies.map((c) => [c.name, c.value]));
}

async function seedSamlProvider(
  app: FastifyInstance,
  options: { provisioningMode?: "AUTO_PROVISION" | "INVITE_REQUIRED" } = {},
) {
  const adminEmail = `saml-admin-${Date.now()}@enterprise.example`;
  const adminSignUp = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    payload: {
      email: adminEmail,
      password: "Password123!",
      name: "SAML Admin",
    },
  });
  expect([200, 201]).toContain(adminSignUp.statusCode);
  const adminId = (JSON.parse(adminSignUp.body) as { user: { id: string } })
    .user.id;

  const org = createOrganization({
    name: "Enterprise SAML Org",
    slug: `enterprise-saml-${Date.now()}`,
  });
  const { metadata, ...orgWithoutMetadata } = org;
  await prisma.organization.create({
    data: metadata === null ? orgWithoutMetadata : { ...orgWithoutMetadata, metadata },
  });

  const sso = createSsoConfig({
    id: `saml-${Date.now()}`,
    organizationId: org.id,
    provider: "GENERIC_SAML",
    protocol: "SAML",
    provisioningMode: options.provisioningMode ?? "AUTO_PROVISION",
    passwordFallback: false,
    enforceSSO: true,
    enabled: true,
    verifiedAt: new Date(),
    issuerUrl: `${AUTH_BASE_URL}/saml/provider/metadata`,
    idpEntityId: "https://idp.enterprise.example/metadata",
    idpSsoUrl: TEST_IDP_SSO_URL,
    idpSloUrl: "https://idp.enterprise.example/slo",
    samlConfig: "",
    oidcConfig: null,
    primaryDomain: "enterprise.example",
    createdByUserId: adminId,
    defaultRole: "TEACHER",
  });
  const samlConfig = buildSamlConfig({
    authBaseUrl: AUTH_BASE_URL,
    providerId: sso.id,
  });

  await prisma.ssoConfig.create({
    data: {
      ...sso,
      issuerUrl: samlConfig.issuer,
      samlConfig: JSON.stringify(samlConfig),
    },
  });

  return { org, sso };
}

async function initiateSaml(app: FastifyInstance, providerId: string) {
  const initiateRes = await app.inject({
    method: "POST",
    url: "/api/auth/sign-in/sso",
    payload: {
      providerId,
      callbackURL: CALLBACK_URL,
      errorCallbackURL: CALLBACK_URL,
    },
  });
  expect(initiateRes.statusCode).toBe(200);
  const body = JSON.parse(initiateRes.body) as {
    url?: string;
    redirect?: boolean;
  };
  expect(body.redirect).toBe(true);
  expect(body.url).toBeTruthy();
  expect(new URL(body.url!).origin).toBe("https://idp.enterprise.example");
  return body.url!;
}

async function completeSignedSamlLogin(options: {
  app: FastifyInstance;
  providerId: string;
  idpRedirectUrl: string;
  email: string;
}) {
  const { samlResponse, relayState } = await createSignedSamlResponse({
    authBaseUrl: AUTH_BASE_URL,
    providerId: options.providerId,
    idpRedirectUrl: options.idpRedirectUrl,
    email: options.email,
  });

  const acsRes = await options.app.inject({
    method: "POST",
    url: `/api/auth/sso/saml2/sp/acs/${options.providerId}`,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams({
      SAMLResponse: samlResponse,
      ...(relayState ? { RelayState: relayState } : {}),
    }).toString(),
  });

  return { acsRes, samlResponse, relayState };
}

describe("SAML enterprise login flow", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("accepts a signed SP-initiated SAML response, provisions the user, issues a session/JWT, and logs out normally", async () => {
    const { org, sso } = await seedSamlProvider(app);
    const loginEmail = `saml-user-${Date.now()}@enterprise.example`;
    const idpRedirectUrl = await initiateSaml(app, sso.id);
    const { acsRes } = await completeSignedSamlLogin({
      app,
      providerId: sso.id,
      idpRedirectUrl,
      email: loginEmail,
    });

    expect(acsRes.statusCode, acsRes.body).toBe(302);
    expect(acsRes.headers.location).toBe(CALLBACK_URL);

    const cookies = cookiesFromRes(acsRes);
    expect(Object.keys(cookies).some((name) => name.includes("session"))).toBe(
      true,
    );

    const sessionRes = await app.inject({
      method: "GET",
      url: "/api/auth/get-session",
      cookies,
    });
    expect(sessionRes.statusCode).toBe(200);
    const sessionBody = JSON.parse(sessionRes.body) as {
      user: { id: string; email: string; activeOrganizationId?: string };
    };
    expect(sessionBody.user.email).toBe(loginEmail);

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies,
    });
    expect(tokenRes.statusCode).toBe(200);
    const token = (JSON.parse(tokenRes.body) as { token: string }).token;
    expect(token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
    const claims = decodeJwt(token);
    expect(claims.organizationId).toBe(org.id);
    expect(claims.organizationRole).toBe("TEACHER");

    const member = await prisma.organizationMember.findFirstOrThrow({
      where: { organizationId: org.id, userId: sessionBody.user.id },
    });
    expect(member.role).toBe("TEACHER");

    const identity = await prisma.ssoIdentity.findUniqueOrThrow({
      where: {
        provider_providerUserId: {
          provider: "GENERIC_SAML",
          providerUserId: loginEmail,
        },
      },
    });
    expect(identity.email).toBe(loginEmail);
    expect(identity.userId).toBe(sessionBody.user.id);

    const signOutRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      cookies,
    });
    expect(signOutRes.statusCode).toBe(200);

    const tokenAfterLogoutRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookiesFromRes(signOutRes),
    });
    expect(tokenAfterLogoutRes.statusCode).toBe(401);
  });

  it("rejects invite-required SAML login for a user that was not invited or pre-provisioned", async () => {
    const { org, sso } = await seedSamlProvider(app, {
      provisioningMode: "INVITE_REQUIRED",
    });
    const loginEmail = `saml-uninvited-${Date.now()}@enterprise.example`;
    const idpRedirectUrl = await initiateSaml(app, sso.id);
    const { acsRes } = await completeSignedSamlLogin({
      app,
      providerId: sso.id,
      idpRedirectUrl,
      email: loginEmail,
    });

    expect(acsRes.statusCode, acsRes.body).toBe(403);
    expect(acsRes.body).toContain("SSO_INVITE_REQUIRED");
    expect(
      Object.keys(cookiesFromRes(acsRes)).some((name) =>
        name.includes("session"),
      ),
    ).toBe(false);

    const user = await prisma.user.findUnique({
      where: { email: loginEmail },
      select: { id: true, activeOrganizationId: true },
    });
    const member = user
      ? await prisma.organizationMember.findFirst({
          where: { organizationId: org.id, userId: user.id },
        })
      : null;

    expect(user?.activeOrganizationId ?? null).toBeNull();
    expect(member).toBeNull();
    await expect(
      prisma.ssoIdentity.findUnique({
        where: {
          provider_providerUserId: {
            provider: "GENERIC_SAML",
            providerUserId: loginEmail,
          },
        },
      }),
    ).resolves.toBeNull();
  });

  it("accepts invite-required SAML login for an invited user without replacing the invited role", async () => {
    const { org, sso } = await seedSamlProvider(app, {
      provisioningMode: "INVITE_REQUIRED",
    });
    const loginEmail = `saml-invited-admin-${Date.now()}@enterprise.example`;
    const invitedMember = createOrganizationMember({
      organizationId: org.id,
      userId: null,
      invitedEmail: loginEmail,
      role: "ORG_ADMIN",
      status: "INVITED",
      joinedAt: null,
    });
    await prisma.organizationMember.create({ data: invitedMember });
    await prisma.userInvite.create({
      data: createUserInvite({
        email: loginEmail,
        organizationId: org.id,
      }),
    });

    const idpRedirectUrl = await initiateSaml(app, sso.id);
    const { acsRes } = await completeSignedSamlLogin({
      app,
      providerId: sso.id,
      idpRedirectUrl,
      email: loginEmail,
    });

    expect(acsRes.statusCode, acsRes.body).toBe(302);
    expect(acsRes.headers.location).toBe(CALLBACK_URL);

    const cookies = cookiesFromRes(acsRes);
    const sessionRes = await app.inject({
      method: "GET",
      url: "/api/auth/get-session",
      cookies,
    });
    expect(sessionRes.statusCode).toBe(200);
    const sessionBody = JSON.parse(sessionRes.body) as {
      user: { id: string; email: string };
    };

    const member = await prisma.organizationMember.findUniqueOrThrow({
      where: { id: invitedMember.id },
    });
    expect(member.userId).toBe(sessionBody.user.id);
    expect(member.invitedEmail).toBeNull();
    expect(member.status).toBe("ACTIVE");
    expect(member.role).toBe("ORG_ADMIN");

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies,
    });
    expect(tokenRes.statusCode).toBe(200);
    const claims = decodeJwt(
      (JSON.parse(tokenRes.body) as { token: string }).token,
    );
    expect(claims.organizationId).toBe(org.id);
    expect(claims.organizationRole).toBe("ORG_ADMIN");
  });

  it("accepts invite-required SAML login for a SCIM-pre-provisioned user without replacing the SCIM role", async () => {
    const { org, sso } = await seedSamlProvider(app, {
      provisioningMode: "INVITE_REQUIRED",
    });
    const loginEmail = `saml-scim-student-${Date.now()}@enterprise.example`;
    const signUp = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: {
        email: loginEmail,
        password: "Password123!",
        name: "SCIM Student",
      },
    });
    expect([200, 201]).toContain(signUp.statusCode);
    const userId = (JSON.parse(signUp.body) as { user: { id: string } }).user
      .id;
    const member = createOrganizationMember({
      organizationId: org.id,
      userId,
      role: "STUDENT",
      status: "ACTIVE",
      provisionedBy: "SCIM",
    });
    await prisma.organizationMember.create({ data: member });

    const idpRedirectUrl = await initiateSaml(app, sso.id);
    const { acsRes } = await completeSignedSamlLogin({
      app,
      providerId: sso.id,
      idpRedirectUrl,
      email: loginEmail,
    });

    expect(acsRes.statusCode, acsRes.body).toBe(302);
    const persistedMember = await prisma.organizationMember.findUniqueOrThrow({
      where: { id: member.id },
    });
    expect(persistedMember.role).toBe("STUDENT");
    expect(persistedMember.provisionedBy).toBe("SCIM");

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookiesFromRes(acsRes),
    });
    expect(tokenRes.statusCode).toBe(200);
    const claims = decodeJwt(
      (JSON.parse(tokenRes.body) as { token: string }).token,
    );
    expect(claims.organizationId).toBe(org.id);
    expect(claims.organizationRole).toBe("STUDENT");
  });

  it("rejects replay of the same signed SAML assertion", async () => {
    const { sso } = await seedSamlProvider(app);
    const idpRedirectUrl = await initiateSaml(app, sso.id);
    const email = `saml-replay-${Date.now()}@enterprise.example`;
    const { acsRes, samlResponse, relayState } = await completeSignedSamlLogin({
      app,
      providerId: sso.id,
      idpRedirectUrl,
      email,
    });
    expect(acsRes.statusCode, acsRes.body).toBe(302);

    const replayRes = await app.inject({
      method: "POST",
      url: `/api/auth/sso/saml2/sp/acs/${sso.id}`,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        SAMLResponse: samlResponse,
        ...(relayState ? { RelayState: relayState } : {}),
      }).toString(),
    });

    expect(replayRes.statusCode).toBe(302);
    expect(replayRes.headers.location).toContain("error=replay_detected");
  });

  it("rejects malformed ACS posts before session creation", async () => {
    const { sso } = await seedSamlProvider(app);
    const res = await app.inject({
      method: "POST",
      url: `/api/auth/sso/saml2/sp/acs/${sso.id}`,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({ SAMLResponse: "not-valid-saml" }).toString(),
    });

    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toContain("error=");
  });

  it("keeps SAML single logout disabled while normal session logout remains the supported path", async () => {
    const { sso } = await seedSamlProvider(app);
    const idpRedirectUrl = await initiateSaml(app, sso.id);
    const { acsRes } = await completeSignedSamlLogin({
      app,
      providerId: sso.id,
      idpRedirectUrl,
      email: `saml-slo-${Date.now()}@enterprise.example`,
    });
    expect(acsRes.statusCode, acsRes.body).toBe(302);

    const initiateSloRes = await app.inject({
      method: "POST",
      url: `/api/auth/sso/saml2/logout/${sso.id}`,
      cookies: cookiesFromRes(acsRes),
      payload: { callbackURL: CALLBACK_URL },
    });
    expect(initiateSloRes.statusCode).toBe(400);
    expect(initiateSloRes.body).toContain("SINGLE_LOGOUT_NOT_ENABLED");
  });
});
