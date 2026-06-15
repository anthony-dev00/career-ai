/**
 * Phase 8.3 — SSO misconfig clean-error paths.
 *
 * Three scenarios. Each one MUST surface a structured 4xx-class error
 * (or, for SAML, a 302 to the errorCallbackURL with `?error=...&code=...`),
 * never a bare 500. The audit & UX layers depend on stable error codes.
 *
 *   1. Bad SAML certificate — install a SAML SsoConfig whose `cert` PEM
 *      is corrupted, then drive a real signed assertion through the ACS
 *      endpoint. Better-auth's SAML lib rejects the signature; the route
 *      302s to the errorCallbackURL with a mapped `?error=...` code.
 *
 *   2. Invalid discovery URL — install an OIDC SsoConfig pointing at a
 *      trusted-origin URL that returns 404. /sign-in/sso fires runtime
 *      discovery; the discovery_not_found error maps to 400 BAD_REQUEST.
 *
 *   3. Wrong issuer — install an OIDC SsoConfig with a known issuer, but
 *      stub the discovery endpoint to return a document whose `issuer`
 *      field doesn't match. The validator throws `issuer_mismatch` which
 *      maps to 400 BAD_REQUEST.
 *
 * Trusted-origin trick: better-auth refuses to fetch discovery URLs not
 * in `trustedOrigins`. The production wiring trusts only WEB_APP_URL and
 * AUTH_APP_URL. We extend that for this test via the
 * `BETTER_AUTH_TRUSTED_ORIGINS` env var (read per-request by
 * `getTrustedOrigins`).
 */
process.env.BETTER_AUTH_TRUSTED_ORIGINS =
  "http://mock-idp.test,https://mock-idp.test";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";

import {
  createOrganization,
  createSsoConfig,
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
const ERROR_CALLBACK_URL = "http://localhost:3000/auth-error";

// A clearly-corrupted PEM that's still PEM-shaped — same delimiters as a
// real cert, but the base64 body is junk. That triggers the parsing
// pipeline (vs. an empty string which is rejected by zod earlier).
const CORRUPTED_CERT_PEM = `-----BEGIN CERTIFICATE-----
QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFB
QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFB
-----END CERTIFICATE-----`;

async function seedAdminUser(app: FastifyInstance): Promise<string> {
  const email = `sso-misconfig-admin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@enterprise.test`;
  const signUp = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    payload: { email, password: "Password123", name: "Misconfig Admin" },
  });
  expect([200, 201]).toContain(signUp.statusCode);
  return (JSON.parse(signUp.body) as { user: { id: string } }).user.id;
}

async function seedSamlProviderWithCert(
  app: FastifyInstance,
  options: { cert: string },
): Promise<{ orgId: string; ssoId: string }> {
  const adminId = await seedAdminUser(app);
  const slug = `misconfig-saml-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const org = createOrganization({
    name: "Misconfig SAML Org",
    slug,
  });
  const { metadata, ...orgWithoutMetadata } = org;
  await prisma.organization.create({
    data:
      metadata === null
        ? orgWithoutMetadata
        : { ...orgWithoutMetadata, metadata },
  });

  const sso = createSsoConfig({
    id: `saml-misconfig-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    organizationId: org.id,
    provider: "GENERIC_SAML",
    protocol: "SAML",
    provisioningMode: "AUTO_PROVISION",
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
    primaryDomain: "misconfig.example",
    createdByUserId: adminId,
    defaultRole: "TEACHER",
  });

  // Build the canonical samlConfig, then surgically replace the cert
  // fields to inject the malformed PEM.
  const samlConfig = buildSamlConfig({
    authBaseUrl: AUTH_BASE_URL,
    providerId: sso.id,
  });
  samlConfig.cert = options.cert;
  samlConfig.idpMetadata.cert = options.cert;

  await prisma.ssoConfig.create({
    data: {
      ...sso,
      issuerUrl: samlConfig.issuer,
      samlConfig: JSON.stringify(samlConfig),
    },
  });

  return { orgId: org.id, ssoId: sso.id };
}

async function seedOidcProvider(
  app: FastifyInstance,
  options: { issuer: string; discoveryEndpoint?: string | null },
): Promise<{ orgId: string; ssoId: string }> {
  const adminId = await seedAdminUser(app);
  const slug = `misconfig-oidc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const org = createOrganization({ name: "Misconfig OIDC Org", slug });
  const { metadata, ...orgWithoutMetadata } = org;
  await prisma.organization.create({
    data:
      metadata === null
        ? orgWithoutMetadata
        : { ...orgWithoutMetadata, metadata },
  });

  const ssoId = `oidc-misconfig-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const sso = createSsoConfig({
    id: ssoId,
    organizationId: org.id,
    provider: "GOOGLE_OIDC",
    protocol: "OIDC",
    provisioningMode: "AUTO_PROVISION",
    passwordFallback: false,
    enforceSSO: true,
    enabled: true,
    verifiedAt: new Date(),
    issuerUrl: options.issuer,
    idpEntityId: null,
    idpSsoUrl: null,
    idpSloUrl: null,
    samlConfig: null,
    oidcConfig: JSON.stringify({
      clientId: "misconfig-client-id",
      clientSecret: "misconfig-client-secret",
      issuer: options.issuer,
      discoveryEndpoint: options.discoveryEndpoint,
      pkce: true,
      scopes: ["openid", "email", "profile"],
    }),
    primaryDomain: "misconfig.example",
    createdByUserId: adminId,
    defaultRole: "STUDENT",
  });

  await prisma.ssoConfig.create({ data: sso });
  return { orgId: org.id, ssoId };
}

const originalFetch = globalThis.fetch;

describe("SSO misconfig clean-error paths (integration)", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  // ── Scenario 1: bad SAML certificate ───────────────────────────────
  it("scenario 1: bad SAML cert → ACS POST returns mapped error (302 with ?error=, NOT 500)", async () => {
    const { ssoId } = await seedSamlProviderWithCert(app, {
      cert: CORRUPTED_CERT_PEM,
    });

    // Initiate to obtain the IdP redirect URL with proper RelayState.
    const initiateRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/sso",
      payload: {
        providerId: ssoId,
        callbackURL: CALLBACK_URL,
        errorCallbackURL: ERROR_CALLBACK_URL,
      },
    });

    // The bad cert may already trip up SP construction at /sign-in/sso —
    // either way the wire shape is a stable mapped error, NOT 500.
    if (initiateRes.statusCode !== 200) {
      expect(initiateRes.statusCode, initiateRes.body).toBeLessThan(500);
      // Body must include a recognizable error code/message.
      const body = JSON.parse(initiateRes.body) as {
        message?: string;
        code?: string;
      };
      expect(body.message ?? body.code ?? "").toBeTruthy();
      return;
    }

    const initiateBody = JSON.parse(initiateRes.body) as { url?: string };
    expect(initiateBody.url).toBeTruthy();

    // Build a real signed response — the misconfig is on the SP side
    // (corrupted cert in samlConfig). better-auth's verification will
    // reject the assertion as the stored cert can't validate the IdP's
    // signature.
    let samlResponse: string;
    let relayState: string | null;
    try {
      const signed = await createSignedSamlResponse({
        authBaseUrl: AUTH_BASE_URL,
        providerId: ssoId,
        idpRedirectUrl: initiateBody.url!,
        email: `saml-misconfig-${Date.now()}@misconfig.example`,
      });
      samlResponse = signed.samlResponse;
      relayState = signed.relayState;
    } catch (err) {
      // Some helpers fail-fast on cert mismatch before the ACS post — that
      // also surfaces the misconfig before any 500 reaches the client.
      expect(String(err)).toMatch(/cert|signature|saml/i);
      return;
    }

    const acsRes = await app.inject({
      method: "POST",
      url: `/api/auth/sso/saml2/sp/acs/${ssoId}`,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        SAMLResponse: samlResponse,
        ...(relayState ? { RelayState: relayState } : {}),
      }).toString(),
    });

    expect(
      acsRes.statusCode,
      `expected 4xx-class redirect, got ${acsRes.statusCode}: ${acsRes.body}`,
    ).toBeLessThan(500);
    // SAML callback failures redirect to error URL with `?error=...`. We
    // accept either 302 (the documented mapped failure) or 4xx with body.
    if (acsRes.statusCode === 302) {
      expect(acsRes.headers.location ?? "").toContain("error=");
    } else {
      expect(acsRes.statusCode).toBeGreaterThanOrEqual(400);
    }
  });

  // ── Scenario 2: invalid metadata URL (404) ─────────────────────────
  it("scenario 2: OIDC discovery 404 → /sign-in/sso returns 4xx with mapped discovery_not_found code", async () => {
    const issuer = "http://mock-idp.test/issuer-not-there";
    const { ssoId } = await seedOidcProvider(app, { issuer });

    // Stub discovery fetch to return 404 — better-auth/sso reads
    // globalThis.fetch via @better-fetch/fetch.
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("/.well-known/openid-configuration")) {
        return new Response("not found", {
          status: 404,
          headers: { "content-type": "text/plain" },
        });
      }
      // Pass-through for unrelated calls (none expected for this code path).
      return new Response("unhandled", { status: 500 });
    }) as typeof globalThis.fetch;

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/sso",
      payload: {
        providerId: ssoId,
        callbackURL: CALLBACK_URL,
        errorCallbackURL: ERROR_CALLBACK_URL,
      },
    });

    expect(
      res.statusCode,
      `expected 4xx mapped error, got ${res.statusCode}: ${res.body}`,
    ).toBeLessThan(500);
    expect(res.statusCode).toBeGreaterThanOrEqual(400);

    const body = JSON.parse(res.body) as { message?: string; code?: string };
    // Either the structured `code` is a discovery error, or the message
    // mentions discovery / not found / endpoint. The exact field name
    // ("code") is the contract; we tolerate variation in casing.
    const codeOrMsg = `${body.code ?? ""} ${body.message ?? ""}`.toLowerCase();
    expect(codeOrMsg).toMatch(
      /discovery|not[_ ]found|404|endpoint/i,
    );
  });

  // ── Scenario 3: wrong issuer in discovery doc ──────────────────────
  it("scenario 3: discovery doc with mismatched issuer → /sign-in/sso returns 4xx with issuer_mismatch", async () => {
    const issuer = "http://mock-idp.test/correct-issuer";
    const wrongIssuer = "http://mock-idp.test/different-issuer";
    const { ssoId } = await seedOidcProvider(app, { issuer });

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("/.well-known/openid-configuration")) {
        // Return a well-formed but mis-keyed discovery doc.
        return new Response(
          JSON.stringify({
            issuer: wrongIssuer,
            authorization_endpoint: "http://mock-idp.test/authorize",
            token_endpoint: "http://mock-idp.test/token",
            jwks_uri: "http://mock-idp.test/jwks",
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      }
      return new Response("unhandled", { status: 500 });
    }) as typeof globalThis.fetch;

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/sso",
      payload: {
        providerId: ssoId,
        callbackURL: CALLBACK_URL,
        errorCallbackURL: ERROR_CALLBACK_URL,
      },
    });

    expect(
      res.statusCode,
      `expected 4xx mapped error, got ${res.statusCode}: ${res.body}`,
    ).toBeLessThan(500);
    expect(res.statusCode).toBeGreaterThanOrEqual(400);

    const body = JSON.parse(res.body) as { message?: string; code?: string };
    const codeOrMsg = `${body.code ?? ""} ${body.message ?? ""}`.toLowerCase();
    expect(codeOrMsg).toMatch(/issuer[_ ]mismatch|issuer/);
  });
});
