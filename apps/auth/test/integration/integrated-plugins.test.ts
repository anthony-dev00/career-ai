import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
  vi,
} from "vitest";
import type { FastifyInstance } from "fastify";
import {
  getTestPrisma,
  createOrganization,
  createSsoConfig,
} from "@thorneai/test-utils";
import { buildApp } from "../../src/server";

const prisma = getTestPrisma();

/**
 * Cross-plugin integration coverage.
 *
 * Drives the REAL `apps/auth/src/lib/better-auth.ts` instance — the one with
 * the custom plugins (`auditHook`, `breakGlass`) PLUS the `@better-auth/sso`
 * and generic OAuth plugins — mounted via Fastify (`buildApp`). Confirms
 * the plugins coexist without conflict and the audit/break-glass/SSO
 * surfaces all behave end-to-end.
 *
 * Plugin-isolated coverage (each plugin in an ephemeral instance) lives in
 * `test/integration/plugins/ba/*.test.ts` — those are the unit-level
 * contracts. This file is the cross-plugin smoke + composition test.
 */

function cookiesFromRes(res: {
  cookies: Array<{ name: string; value: string }>;
}): Record<string, string> {
  return Object.fromEntries(res.cookies.map((c) => [c.name, c.value]));
}

describe("integrated plugins (real auth instance)", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  // ── Scenarios 1-3: regression + audit-hook surface ──────────────────────

  it("scenario 1 (regression): full email/password flow still issues a JWT after all 5 plugins are wired", async () => {
    const email = `integrated-1-${Date.now()}@example.com`;
    const password = "Password123";

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "Integrated Regression" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);

    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
    });
    expect(signInRes.statusCode).toBe(200);
    const cookies = cookiesFromRes(signInRes);
    expect(Object.keys(cookies).length).toBeGreaterThan(0);

    // /token must still issue a valid RS256 JWT — the JWT plugin's path
    // is unaffected by the new plugins, but a regression where the
    // ssoPlugin's hook order broke the signed-in session would surface
    // as a 401 here.
    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies,
    });
    expect(tokenRes.statusCode).toBe(200);
    const { token } = JSON.parse(tokenRes.body);
    expect(typeof token).toBe("string");
    expect(token.split(".").length).toBe(3);
  });

  it("scenario 2: AUTH_LOGIN_SUCCESS audit row is written on a successful password sign-in", async () => {
    const email = `integrated-2-${Date.now()}@example.com`;
    const password = "Password123";

    await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "Audit Login Success" },
    });

    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
    });
    expect(signInRes.statusCode).toBe(200);

    const audits = await prisma.organizationAuditLog.findMany({
      where: { event: "AUTH_LOGIN_SUCCESS" },
    });
    expect(audits.length).toBeGreaterThanOrEqual(1);
    // The most recent entry should reference our user.
    const latest = audits[audits.length - 1]!;
    expect(latest.metadata).toMatchObject({ method: "password", email });
  });

  it("scenario 3: AUTH_LOGIN_FAILED audit row is written on a wrong-password sign-in", async () => {
    const email = `integrated-3-${Date.now()}@example.com`;

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password: "Password123", name: "Audit Login Fail" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);
    const userId: string = JSON.parse(signUpRes.body).user.id;

    const failRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password: "WrongPassword9" },
    });
    expect(failRes.statusCode).toBe(401);

    const audits = await prisma.organizationAuditLog.findMany({
      where: { event: "AUTH_LOGIN_FAILED" },
    });
    expect(audits.length).toBeGreaterThanOrEqual(1);
    const latest = audits[audits.length - 1]!;
    // Audit hook now backfills userId via Prisma email lookup so
    // brute-force / failed-login dashboards can pivot per-account.
    expect(latest.userId).toBe(userId);
    expect(latest.metadata).toMatchObject({ method: "password", email });
  });

  // ── Scenarios 4-5: break-glass enforcement ──────────────────────────────

  it("scenario 4: SSO-enforced org without an open break-glass window blocks password sign-in (FORBIDDEN)", async () => {
    const email = `integrated-4-${Date.now()}@example.com`;
    const password = "Password123";

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "BG Block" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);
    const userId: string = JSON.parse(signUpRes.body).user.id;

    // Seed an SSO-enforced org with passwordFallback=false and NO open window.
    const org = createOrganization();
    await prisma.organization.create({ data: org });
    const sso = createSsoConfig({
      organizationId: org.id,
      enforceSSO: true,
      passwordFallback: false,
      breakGlassActiveUntil: null,
      enabled: true,
    });
    await prisma.ssoConfig.create({ data: sso });
    await prisma.organizationMember.create({
      data: {
        organizationId: org.id,
        userId,
        role: "STUDENT",
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });

    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
    });
    // breakGlass throws APIError("FORBIDDEN") which better-auth surfaces
    // as 403 (auth failures via password become 401 inside the handler;
    // an external before-hook FORBIDDEN throw stays 403).
    expect(signInRes.statusCode).toBe(403);

    const blockedAudits = await prisma.organizationAuditLog.findMany({
      where: { event: "PASSWORD_LOGIN_BLOCKED", userId },
    });
    expect(blockedAudits).toHaveLength(1);
    expect(blockedAudits[0]!.organizationId).toBe(org.id);
  });

  it("scenario 5: open break-glass window allows password sign-in and writes a BREAK_GLASS_USED audit", async () => {
    const email = `integrated-5-${Date.now()}@example.com`;
    const password = "Password123";

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "BG Allow" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);
    const userId: string = JSON.parse(signUpRes.body).user.id;

    // Open window — 1 hour into the future.
    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000);
    const org = createOrganization();
    await prisma.organization.create({ data: org });
    const sso = createSsoConfig({
      organizationId: org.id,
      enforceSSO: true,
      passwordFallback: false,
      breakGlassActiveUntil: futureExpiry,
      enabled: true,
    });
    await prisma.ssoConfig.create({ data: sso });
    await prisma.organizationMember.create({
      data: {
        organizationId: org.id,
        userId,
        role: "STUDENT",
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });

    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
    });
    expect(signInRes.statusCode).toBe(200);

    const usedAudits = await prisma.organizationAuditLog.findMany({
      where: { event: "BREAK_GLASS_USED", userId },
    });
    expect(usedAudits).toHaveLength(1);
    expect(usedAudits[0]!.organizationId).toBe(org.id);

    // And the success audit also fires (auditHook runs as the LAST hook
    // in the chain, so its post-success row is independent of break-glass).
    const successAudits = await prisma.organizationAuditLog.findMany({
      where: { event: "AUTH_LOGIN_SUCCESS", userId },
    });
    expect(successAudits.length).toBeGreaterThanOrEqual(1);
  });

  // ── Scenario 6: sign-out audit ──────────────────────────────────────────

  it("scenario 6: sign-out for a password user writes AUTH_LOGOUT_SUCCESS audit row", async () => {
    const email = `integrated-6-${Date.now()}@example.com`;
    const password = "Password123";

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "Logout Audit" },
    });
    const cookies = cookiesFromRes(signUpRes);

    const signOutRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      cookies,
    });
    expect(signOutRes.statusCode).toBe(200);

    const logouts = await prisma.organizationAuditLog.findMany({
      where: { event: "AUTH_LOGOUT_SUCCESS" },
    });
    expect(logouts.length).toBeGreaterThanOrEqual(1);
    expect(logouts[logouts.length - 1]!.metadata).toMatchObject({
      method: "password",
    });
  });

  // ── Scenario 7: SLO removed (was: SLO_INITIATED on sign-out for SAML user)

  // SLO support was deliberately removed; SAML sign-out now flows through
  // better-auth's normal session deletion path with no special audit row.

  // ── Scenarios 8-9: Clever / ClassLink genericOAuth flows ────────────────

  // Both Clever and ClassLink use the genericOAuth plugin under the hood,
  // which routes its sign-in through `/api/auth/sign-in/oauth2` and
  // its callback through `/api/auth/oauth2/callback/<providerId>`.
  // We stub global `fetch` to serve the IdP's token + userinfo endpoints,
  // then assert a session cookie is issued and a User row materializes.

  describe("OAuth provider flows (Clever + ClassLink)", () => {
    let fetchSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      // Default: any unhandled outbound call is a test bug.
      fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockImplementation(
          async () => new Response("unhandled", { status: 599 }),
        );
    });

    afterEach(() => {
      fetchSpy.mockRestore();
    });

    /**
     * Drive a full sign-in → callback flow for the genericOAuth plugins.
     * We use Fastify's `inject` to keep the cookie handling
     * consistent with the rest of this file.
     */
    async function driveOauthCallback(opts: {
      providerId: "clever" | "classlink";
      handlers: (call: {
        url: string;
        method?: string;
        headers: Record<string, string>;
        body: string | null;
      }) => Response | Promise<Response>;
    }): Promise<{
      callbackStatusCode: number;
      cookies: Array<{ name: string; value: string }>;
    }> {
      // Step 1 — sign-in to generate the signed state cookie.
      const signInRes = await app.inject({
        method: "POST",
        url: "/api/auth/sign-in/oauth2",
        payload: {
          providerId: opts.providerId,
          callbackURL: "http://localhost:3000/post-login",
        },
      });
      expect(signInRes.statusCode).toBe(200);
      const { url: authUrl } = JSON.parse(signInRes.body) as { url: string };
      const stateParam = new URL(authUrl).searchParams.get("state");
      expect(stateParam).toBeTruthy();
      const stateCookies = signInRes.cookies;
      const cookieJar = Object.fromEntries(
        stateCookies.map((c) => [c.name, c.value]),
      );

      // Replace the default fetch with the per-test handler.
      fetchSpy.mockImplementation(async (input, init) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        const method =
          init?.method ??
          (input instanceof Request ? input.method : undefined);
        const body =
          typeof init?.body === "string"
            ? init.body
            : init?.body instanceof URLSearchParams
              ? init.body.toString()
              : null;
        const hdrs: Record<string, string> = {};
        if (init?.headers instanceof Headers) {
          for (const [k, v] of init.headers.entries()) hdrs[k] = v;
        } else if (Array.isArray(init?.headers)) {
          for (const [k, v] of init!.headers as Array<[string, string]>)
            hdrs[k] = v;
        } else if (init?.headers) {
          Object.assign(hdrs, init.headers as Record<string, string>);
        }
        return opts.handlers({ url, method, headers: hdrs, body });
      });

      // Step 2 — IdP redirect back to /oauth2/callback/<providerId>.
      const callbackRes = await app.inject({
        method: "GET",
        url: `/api/auth/oauth2/callback/${opts.providerId}?code=test-code&state=${encodeURIComponent(stateParam!)}`,
        cookies: cookieJar,
      });
      return {
        callbackStatusCode: callbackRes.statusCode,
        cookies: callbackRes.cookies,
      };
    }

    it("scenario 8: Clever OAuth flow signs the user in (token → /me → canonical user) and a session cookie is issued", async () => {
      const cleverEmail = `integrated-8-${Date.now()}@example.org`;
      const cleverId = `cl-${Date.now()}`;
      const { callbackStatusCode, cookies } = await driveOauthCallback({
        providerId: "clever",
        handlers: (call) => {
          if (call.url === "https://clever.com/oauth/tokens") {
            return new Response(
              JSON.stringify({
                access_token: "clever-token-8",
                token_type: "bearer",
              }),
              {
                status: 200,
                headers: { "content-type": "application/json" },
              },
            );
          }
          if (call.url === "https://api.clever.com/v3.0/me") {
            return new Response(
              JSON.stringify({
                data: { id: cleverId },
                links: [{ rel: "canonical", uri: `/v3.0/users/${cleverId}` }],
              }),
              {
                status: 200,
                headers: { "content-type": "application/json" },
              },
            );
          }
          if (call.url === `https://api.clever.com/v3.0/users/${cleverId}`) {
            return new Response(
              JSON.stringify({
                data: {
                  email: cleverEmail,
                  name: { first: "Ada", last: "Lovelace" },
                },
              }),
              {
                status: 200,
                headers: { "content-type": "application/json" },
              },
            );
          }
          return new Response("unexpected", { status: 500 });
        },
      });
      expect([200, 302, 303]).toContain(callbackStatusCode);
      expect(cookies.length).toBeGreaterThan(0);

      // A User row was materialized via the genericOAuth → handleOAuthUserInfo path.
      const user = await prisma.user.findUnique({
        where: { email: cleverEmail },
      });
      expect(user).toBeTruthy();

      // And a BaAccount row links the user to the Clever providerId.
      const accounts = await prisma.account.findMany({
        where: { userId: user!.id, providerId: "clever" },
      });
      expect(accounts).toHaveLength(1);
    });

    it("scenario 9: ClassLink OAuth flow signs the user in via /v2/my/info and a session cookie is issued", async () => {
      const classlinkEmail = `integrated-9-${Date.now()}@example.org`;
      const sourcedId = `sid-${Date.now()}`;

      const { callbackStatusCode, cookies } = await driveOauthCallback({
        providerId: "classlink",
        handlers: (call) => {
          if (
            call.url === "https://launchpad.classlink.com/oauth2/v2/token"
          ) {
            return new Response(
              JSON.stringify({
                access_token: "cl-token-9",
                token_type: "bearer",
              }),
              {
                status: 200,
                headers: { "content-type": "application/json" },
              },
            );
          }
          if (call.url === "https://nodeapi.classlink.com/v2/my/info") {
            return new Response(
              JSON.stringify({
                UserId: "user-9",
                SourcedId: sourcedId,
                Email: classlinkEmail,
                FirstName: "Bea",
                LastName: "Test",
                Role: "Teacher",
              }),
              {
                status: 200,
                headers: { "content-type": "application/json" },
              },
            );
          }
          return new Response("unexpected", { status: 500 });
        },
      });
      expect([200, 302, 303]).toContain(callbackStatusCode);
      expect(cookies.length).toBeGreaterThan(0);

      const user = await prisma.user.findUnique({
        where: { email: classlinkEmail },
      });
      expect(user).toBeTruthy();

      const accounts = await prisma.account.findMany({
        where: { userId: user!.id, providerId: "classlink" },
      });
      expect(accounts).toHaveLength(1);
    });
  });

  // ── Scenario 10: @better-auth/sso provider seeded + sign-in initiates ───

  it("scenario 10: a seeded @better-auth/sso OIDC provider initiates sign-in (returns redirect URL to IdP)", async () => {
    // SsoConfig is the source of truth. Seed a User to act as the
    // provider creator (`createdByUserId` is the better-auth/sso `userId`).
    const adminEmail = `integrated-10-admin-${Date.now()}@example.com`;
    const adminSignUp = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: {
        email: adminEmail,
        password: "Password123",
        name: "BA SSO Admin",
      },
    });
    expect([200, 201]).toContain(adminSignUp.statusCode);
    const adminId: string = JSON.parse(adminSignUp.body).user.id;

    // Create an Organization to scope the SSO provider to.
    const org = createOrganization();
    await prisma.organization.create({ data: org });

    // Insert a SsoConfig row directly with the computed oidcConfig JSON
    // column. We use a real OIDC provider URL pattern (Microsoft Entra-style)
    // — the plugin only validates the URL is a string; it does not call
    // the discovery endpoint until the callback. That makes this scenario
    // a clean "is the route mounted, can it look up the provider, can it
    // issue a redirect URL" smoke test.
    const issuer = "https://login.microsoftonline.com/example/v2.0";
    const oidcConfigJson = JSON.stringify({
      issuer,
      pkce: true,
      clientId: "ba-sso-client-id-10",
      clientSecret: "ba-sso-client-secret-10",
      discoveryEndpoint: `${issuer}/.well-known/openid-configuration`,
      authorizationEndpoint: `${issuer}/authorize`,
      tokenEndpoint: `${issuer}/token`,
      userInfoEndpoint: `${issuer}/userinfo`,
      jwksEndpoint: `${issuer}/discovery/keys`,
      scopes: ["openid", "profile", "email"],
      mapping: {
        id: "sub",
        email: "email",
        name: "name",
      },
    });

    await prisma.ssoConfig.create({
      data: {
        id: `ssocfg-10-${Date.now()}`,
        organizationId: org.id,
        provider: "MICROSOFT_OIDC",
        protocol: "OIDC",
        provisioningMode: "AUTO_PROVISION",
        passwordFallback: false,
        enforceSSO: false,
        enabled: true,
        issuerUrl: issuer,
        oidcConfig: oidcConfigJson,
        samlConfig: null,
        primaryDomain: "example.org",
        createdByUserId: adminId,
      },
    });

    // Initiate sign-in — the plugin should look up the provider by domain
    // (extracted from the email) and return an authorize-URL pointing to
    // the IdP's authorizationEndpoint.
    const initiateRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/sso",
      payload: {
        email: `someone@example.org`,
        callbackURL: "http://localhost:3000/post-login",
      },
    });
    // @better-auth/sso's `/sign-in/sso` endpoint returns 200 with a JSON body
    // `{ url, redirect: true }` (the same well-known shape better-auth uses
    // for its email-link flows) — NOT a 3xx. If a future SDK upgrade ever
    // changes that to a redirect status, this assertion must FAIL so we
    // notice and update the contract — not silently skip the body checks.
    expect(initiateRes.statusCode).toBe(200);
    const body = JSON.parse(initiateRes.body) as {
      url?: string;
      redirect?: boolean;
    };
    expect(body.url).toBeTruthy();
    const redirectTo = new URL(body.url!);
    // The redirect targets the IdP, not our own callback.
    expect(redirectTo.origin).toBe("https://login.microsoftonline.com");
    // And carries a state param so the callback can correlate.
    expect(redirectTo.searchParams.get("state")).toBeTruthy();
  });
});
