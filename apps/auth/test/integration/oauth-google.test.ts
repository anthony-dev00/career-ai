/**
 * Phase 8.5 — OAuth (Google) round-trip with a mocked OIDC provider.
 *
 * Drives a full sign-in via the @better-auth/sso plugin against a real
 * Fastify-based mock OIDC IdP. The IdP signs the id_token with a fresh
 * RSA keypair (generated in-memory at test-setup time, never committed).
 *
 * Wire shape:
 *   1. Test POSTs /api/auth/sign-in/sso with the configured providerId →
 *      the route returns 200 with `{ url, redirect: true }` where `url` is
 *      the IdP's /authorize URL plus state/PKCE params.
 *   2. Test follows the redirect into the mock /authorize, which 302s
 *      back to /api/auth/sso/callback/<providerId>?code=...&state=...
 *   3. Test invokes the auth server's callback. Better-auth POSTs to the
 *      mock /token, validates the id_token against the mock JWKS, and
 *      mints a Session cookie + (optionally) auto-provisions the User.
 *   4. Test asserts:
 *      - User row created with the mock IdP's email/name
 *      - Session cookie present on the callback response
 *      - JWT mintable via /api/auth/token; claims line up
 *
 * USER_AUTO_PROVISIONED audit row: the OIDC code path in
 * sso-callbacks.ts now emits this event on first contact (Phase 9 fix),
 * so the round-trip below asserts the row exists with the expected
 * organizationId and metadata. Subsequent logins by the same user are
 * idempotent — only the first sign-in writes a row.
 *
 * Trusted-origin trick: better-auth refuses to fetch discovery URLs not
 * in `trustedOrigins`. The mock IdP binds to 127.0.0.1:<port>; we extend
 * BETTER_AUTH_TRUSTED_ORIGINS at module-init so the mock origin passes.
 */
process.env.BETTER_AUTH_TRUSTED_ORIGINS =
  "http://127.0.0.1:35000,http://127.0.0.1:35001,http://127.0.0.1:35002,http://127.0.0.1:35003,http://127.0.0.1:35004";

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
import { startMockOidcIdp, nextMockOidcPort, type MockOidcServer } from "../helpers/mock-oidc-idp";

const prisma = getTestPrisma();
const AUTH_BASE_URL = "http://localhost:4000";
const CALLBACK_URL = "http://localhost:3000/dashboard";

function cookiesFromRes(res: LightMyRequestResponse): Record<string, string> {
  return Object.fromEntries(res.cookies.map((c) => [c.name, c.value]));
}

function buildCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function seedAdminUser(app: FastifyInstance): Promise<string> {
  const email = `oauth-google-admin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@enterprise.test`;
  const signUp = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    payload: { email, password: "Password123", name: "OAuth Google Admin" },
  });
  expect([200, 201]).toContain(signUp.statusCode);
  return (JSON.parse(signUp.body) as { user: { id: string } }).user.id;
}

async function seedGoogleOidcProvider(
  app: FastifyInstance,
  options: {
    issuer: string;
    clientId: string;
    clientSecret: string;
    provisioningMode?: "AUTO_PROVISION" | "INVITE_REQUIRED";
  },
): Promise<{ orgId: string; ssoId: string }> {
  const adminId = await seedAdminUser(app);
  const slug = `oauth-google-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const org = createOrganization({ name: "OAuth Google Org", slug });
  const { metadata, ...orgWithoutMetadata } = org;
  await prisma.organization.create({
    data:
      metadata === null
        ? orgWithoutMetadata
        : { ...orgWithoutMetadata, metadata },
  });

  const ssoId = `oidc-google-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const sso = createSsoConfig({
    id: ssoId,
    organizationId: org.id,
    provider: "GOOGLE_OIDC",
    protocol: "OIDC",
    provisioningMode: options.provisioningMode ?? "AUTO_PROVISION",
    passwordFallback: false,
    enforceSSO: false,
    enabled: true,
    verifiedAt: new Date(),
    issuerUrl: options.issuer,
    idpEntityId: null,
    idpSsoUrl: null,
    idpSloUrl: null,
    samlConfig: null,
    // Tell @better-auth/sso to do runtime discovery (omit endpoints to
    // trip needsRuntimeDiscovery), pointing at our mock issuer.
    oidcConfig: JSON.stringify({
      clientId: options.clientId,
      clientSecret: options.clientSecret,
      issuer: options.issuer,
      // discoveryEndpoint stays absent — better-auth derives it as
      // <issuer>/.well-known/openid-configuration.
      pkce: true,
      scopes: ["openid", "email", "profile"],
    }),
    primaryDomain: "oauth-google.example",
    createdByUserId: adminId,
    defaultRole: "STUDENT",
  });
  await prisma.ssoConfig.create({ data: sso });
  return { orgId: org.id, ssoId };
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
  const authorizeUrl = new URL(initiateBody.url!);
  const initiateCookies = cookiesFromRes(initiateRes);

  const idpRes = await fetch(authorizeUrl.toString(), {
    redirect: "manual",
  });
  expect(idpRes.status).toBe(302);
  const callbackTarget = idpRes.headers.get("location");
  expect(callbackTarget).toBeTruthy();

  const callbackUrl = new URL(callbackTarget!);
  expect(callbackUrl.searchParams.get("code")).toBeTruthy();
  expect(callbackUrl.searchParams.get("state")).toBeTruthy();

  return app.inject({
    method: "GET",
    url: callbackUrl.pathname + callbackUrl.search,
    headers: { cookie: buildCookieHeader(initiateCookies) },
  });
}

describe("OAuth (Google) round-trip with mocked OIDC provider (integration)", () => {
  let app: FastifyInstance;
  let idp: MockOidcServer;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    const port = nextMockOidcPort();
    const issuer = `http://127.0.0.1:${port}`;
    idp = await startMockOidcIdp({
      port,
      issuer,
      user: {
        sub: "google-mock-user-1",
        email: "google-mock-user@oauth-google.example",
        name: "Mock Google User",
        given_name: "Mock",
        family_name: "User",
        emailVerified: true,
      },
    });
  });

  afterAll(async () => {
    await idp.close();
    await app.close();
  });

  it("provisions a User on the mock IdP's identity, mints a JWT with correct claims", async () => {
    idp.setUser({
      sub: "google-mock-user-1",
      email: "google-mock-user@oauth-google.example",
      name: "Mock Google User",
      given_name: "Mock",
      family_name: "User",
      emailVerified: true,
    });
    const { orgId, ssoId } = await seedGoogleOidcProvider(app, {
      issuer: idp.origin,
      clientId: "mock-google-client-id",
      clientSecret: "mock-google-client-secret",
    });

    // ── 1. /sign-in/sso → returns the IdP /authorize URL with state.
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

    const authorizeUrl = new URL(initiateBody.url!);
    expect(authorizeUrl.origin).toBe(idp.origin);
    expect(authorizeUrl.pathname).toBe("/authorize");
    expect(authorizeUrl.searchParams.get("client_id")).toBe(
      "mock-google-client-id",
    );
    expect(authorizeUrl.searchParams.get("state")).toBeTruthy();
    expect(authorizeUrl.searchParams.get("redirect_uri")).toContain(
      "/api/auth/sso/callback/",
    );
    // Carry the state cookie set by /sign-in/sso onto the callback —
    // better-auth reads it to validate the state echoed back from the IdP.
    const initiateCookies = cookiesFromRes(initiateRes);

    // ── 2. Hit the mock IdP /authorize via real fetch — it 302s with a
    // ?code=... back to the auth server's /sso/callback URL.
    const idpRes = await fetch(authorizeUrl.toString(), {
      redirect: "manual",
    });
    expect(idpRes.status).toBe(302);
    const callbackTarget = idpRes.headers.get("location");
    expect(callbackTarget).toBeTruthy();

    // ── 3. The callback target points at the auth server's /api/auth/...
    // path on its baseURL. Strip off the origin so we can app.inject().
    const callbackUrl = new URL(callbackTarget!);
    expect(callbackUrl.searchParams.get("code")).toBeTruthy();
    expect(callbackUrl.searchParams.get("state")).toBeTruthy();
    const callbackPath = callbackUrl.pathname + callbackUrl.search;

    // ── 4. Drive the SSO callback. better-auth POSTs to mock /token,
    // verifies the id_token via mock /jwks, then 302s to the configured
    // CALLBACK_URL (or fallback) with a Session cookie set.
    const callbackRes = await app.inject({
      method: "GET",
      url: callbackPath,
      headers: { cookie: buildCookieHeader(initiateCookies) },
    });
    expect(
      callbackRes.statusCode,
      `callback response: ${callbackRes.body}`,
    ).toBe(302);
    // Callback should redirect to the originally-requested CALLBACK_URL
    // (or a derivative). We accept any redirect that's on the web app
    // origin — it must NOT be an error path.
    const callbackLocation = callbackRes.headers.location ?? "";
    expect(
      typeof callbackLocation === "string" ? callbackLocation : "",
      `callback redirected somewhere unexpected: ${callbackLocation}`,
    ).not.toContain("error=");

    const callbackCookies = cookiesFromRes(callbackRes);
    expect(
      Object.keys(callbackCookies).some((name) => name.includes("session")),
    ).toBe(true);

    // ── 5. User row exists with the mock IdP's email + name.
    const userRow = await prisma.user.findFirst({
      where: { email: "google-mock-user@oauth-google.example" },
    });
    expect(userRow, "expected User row provisioned from id_token claims").toBeTruthy();
    expect(userRow?.email).toBe("google-mock-user@oauth-google.example");
    expect(userRow?.name).toBe("Mock Google User");

    // ── 6. /api/auth/token mints a JWT from the freshly-issued session.
    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: callbackCookies,
    });
    expect(tokenRes.statusCode).toBe(200);
    const { token } = JSON.parse(tokenRes.body) as { token: string };
    expect(token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);

    const claims = decodeJwt(token);
    expect(claims.sub).toBe(userRow!.id);
    expect(claims.email).toBe("google-mock-user@oauth-google.example");
    // Claims must carry a Thorne-side issuer / audience, NOT the mock
    // IdP's issuer. The mock IdP signs the id_token, but the JWT minted
    // by /api/auth/token is the apps/auth-issued one.
    expect(claims.iss).toBe(process.env.JWT_ISSUER);
    expect(claims.aud).toBe(process.env.JWT_AUDIENCE);

    // ── 7. SsoIdentity row should NOT exist for OIDC providers — the
    // production `provisionUserForSso` callback in
    // apps/auth/src/lib/sso-callbacks.ts early-returns when
    // `ssoConfig.protocol !== "SAML"`. This is expected behavior; the
    // assertion locks down that contract so a future change can't
    // silently mirror SsoIdentity rows for OIDC without reviewing the
    // SCIM-side coupling.
    const ssoIdentity = await prisma.ssoIdentity.findUnique({
      where: {
        provider_providerUserId: {
          provider: "GOOGLE_OIDC",
          providerUserId: "google-mock-user-1",
        },
      },
    });
    expect(ssoIdentity).toBeNull();

    // ── 8. USER_AUTO_PROVISIONED audit row exists for the OIDC user.
    // Phase 9 product fix: the SAML-only early-return was lifted so OIDC
    // providers also surface in the audit UI's "auto-provisioned" filter.
    // Emission is idempotent (looks up an existing row before writing).
    const autoProvisionedRow = await prisma.organizationAuditLog.findFirst({
      where: {
        event: "USER_AUTO_PROVISIONED",
        organizationId: orgId,
        targetUserId: userRow!.id,
      },
    });
    expect(
      autoProvisionedRow,
      "expected USER_AUTO_PROVISIONED audit row for OIDC sign-in",
    ).toBeTruthy();
    expect(
      (autoProvisionedRow!.metadata as { provider?: string } | null)?.provider,
    ).toBe("GOOGLE_OIDC");

    // Sanity: org row was correctly seeded.
    expect(await prisma.organization.findUnique({ where: { id: orgId } })).toBeTruthy();
  });

  it("rejects invite-required OIDC login for a user that was not invited or pre-provisioned", async () => {
    const loginEmail = `oidc-uninvited-${Date.now()}@oauth-google.example`;
    idp.setUser({
      sub: `oidc-uninvited-${Date.now()}`,
      email: loginEmail,
      name: "Uninvited OIDC User",
      emailVerified: true,
    });
    const { orgId, ssoId } = await seedGoogleOidcProvider(app, {
      issuer: idp.origin,
      clientId: "mock-google-invite-required-client-id",
      clientSecret: "mock-google-invite-required-client-secret",
      provisioningMode: "INVITE_REQUIRED",
    });

    const callbackRes = await completeOidcLogin(app, ssoId);

    expect(callbackRes.statusCode, callbackRes.body).toBe(403);
    expect(callbackRes.body).toContain("SSO_INVITE_REQUIRED");
    expect(
      Object.keys(cookiesFromRes(callbackRes)).some((name) =>
        name.includes("session"),
      ),
    ).toBe(false);

    const user = await prisma.user.findUnique({
      where: { email: loginEmail },
      select: { id: true, activeOrganizationId: true },
    });
    const member = user
      ? await prisma.organizationMember.findFirst({
          where: { organizationId: orgId, userId: user.id },
        })
      : null;
    expect(user).toBeNull();
    expect(user?.activeOrganizationId ?? null).toBeNull();
    expect(member).toBeNull();
    await expect(
      prisma.organizationAuditLog.findFirst({
        where: {
          event: "USER_AUTO_PROVISIONED",
          organizationId: orgId,
          targetUserId: user?.id,
        },
      }),
    ).resolves.toBeNull();
  });

  it("accepts invite-required OIDC login for an invited user without replacing the invited role", async () => {
    const loginEmail = `oidc-invited-admin-${Date.now()}@oauth-google.example`;
    idp.setUser({
      sub: `oidc-invited-admin-${Date.now()}`,
      email: loginEmail,
      name: "Invited OIDC Admin",
      emailVerified: true,
    });
    const { orgId, ssoId } = await seedGoogleOidcProvider(app, {
      issuer: idp.origin,
      clientId: "mock-google-invited-client-id",
      clientSecret: "mock-google-invited-client-secret",
      provisioningMode: "INVITE_REQUIRED",
    });
    const invitedMember = createOrganizationMember({
      organizationId: orgId,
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
        organizationId: orgId,
      }),
    });

    const callbackRes = await completeOidcLogin(app, ssoId);

    expect(callbackRes.statusCode, callbackRes.body).toBe(302);
    expect(callbackRes.headers.location).not.toContain("error=");
    const callbackCookies = cookiesFromRes(callbackRes);
    expect(
      Object.keys(callbackCookies).some((name) => name.includes("session")),
    ).toBe(true);

    const sessionRes = await app.inject({
      method: "GET",
      url: "/api/auth/get-session",
      cookies: callbackCookies,
    });
    expect(sessionRes.statusCode).toBe(200);
    const sessionBody = JSON.parse(sessionRes.body) as {
      user: { id: string; email: string };
    };
    expect(sessionBody.user.email).toBe(loginEmail);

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
      cookies: callbackCookies,
    });
    expect(tokenRes.statusCode).toBe(200);
    const claims = decodeJwt(
      (JSON.parse(tokenRes.body) as { token: string }).token,
    );
    expect(claims.organizationId).toBe(orgId);
    expect(claims.organizationRole).toBe("ORG_ADMIN");
  });

  it("accepts invite-required OIDC login for a SCIM-pre-provisioned user without replacing the SCIM role", async () => {
    const loginEmail = `oidc-scim-student-${Date.now()}@oauth-google.example`;
    const oidcSub = `oidc-scim-student-${Date.now()}`;
    idp.setUser({
      sub: oidcSub,
      email: loginEmail,
      name: "SCIM OIDC Student",
      emailVerified: true,
    });
    const { orgId, ssoId } = await seedGoogleOidcProvider(app, {
      issuer: idp.origin,
      clientId: "mock-google-scim-client-id",
      clientSecret: "mock-google-scim-client-secret",
      provisioningMode: "INVITE_REQUIRED",
    });
    const signUp = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: {
        email: loginEmail,
        password: "Password123!",
        name: "SCIM OIDC Student",
      },
    });
    expect([200, 201]).toContain(signUp.statusCode);
    const userId = (JSON.parse(signUp.body) as { user: { id: string } }).user
      .id;
    const member = createOrganizationMember({
      organizationId: orgId,
      userId,
      role: "STUDENT",
      status: "ACTIVE",
      provisionedBy: "SCIM",
    });
    await prisma.organizationMember.create({ data: member });

    const callbackRes = await completeOidcLogin(app, ssoId);

    expect(callbackRes.statusCode, callbackRes.body).toBe(302);
    const persistedMember = await prisma.organizationMember.findUniqueOrThrow({
      where: { id: member.id },
    });
    expect(persistedMember.role).toBe("STUDENT");
    expect(persistedMember.provisionedBy).toBe("SCIM");

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookiesFromRes(callbackRes),
    });
    expect(tokenRes.statusCode).toBe(200);
    const claims = decodeJwt(
      (JSON.parse(tokenRes.body) as { token: string }).token,
    );
    expect(claims.sub).toBe(userId);
    expect(claims.organizationId).toBe(orgId);
    expect(claims.organizationRole).toBe("STUDENT");

    const linkedAccount = await prisma.account.findFirst({
      where: { userId, providerId: ssoId, accountId: oidcSub },
    });
    expect(linkedAccount).toBeTruthy();
  });
});
