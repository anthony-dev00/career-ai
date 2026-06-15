/**
 * Mock OIDC IdP harness — a small Fastify app that implements the four
 * endpoints @better-auth/sso talks to during OIDC discovery + the
 * authorization-code grant:
 *
 *   - GET  /.well-known/openid-configuration  → discovery doc
 *   - GET  /authorize                          → 302 with ?code=...&state=...
 *   - POST /token                              → id_token (RS256) + access_token
 *   - GET  /jwks                               → public key
 *   - GET  /userinfo                           → claims (sub, email, name)
 *
 * Designed to be reusable for Microsoft / Clever / ClassLink OIDC scenarios
 * — pass `issuer` and the user-claim profile via `MockOidcOptions`.
 *
 * Keypair is generated at start time (RSA 2048) so nothing is committed.
 */
import Fastify, { type FastifyInstance } from "fastify";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { exportJWK, SignJWT, importPKCS8 } from "jose";

export interface MockOidcUser {
  sub: string;
  email: string;
  name: string;
  emailVerified?: boolean;
  given_name?: string;
  family_name?: string;
  picture?: string;
}

export interface MockOidcOptions {
  /**
   * Listen port. The harness binds 127.0.0.1:<port>; pick something free
   * per-test to avoid races when multiple tests boot the harness.
   */
  port: number;
  /**
   * Stable issuer URL the discovery doc will return as `issuer`. Should
   * match the URL the auth server uses to reach this harness (e.g.
   * `http://127.0.0.1:<port>`).
   */
  issuer: string;
  /**
   * Static user record that /userinfo and the id_token claim will mirror.
   * Tests can mutate this via `setUser` between sign-in attempts to
   * exercise different IdP responses without rebuilding the harness.
   */
  user: MockOidcUser;
  /**
   * Optional override hook for /token responses. Returns either undefined
   * (use the default) or a custom shape (e.g. malformed token, wrong
   * signature). Used by negative-path tests.
   */
  tokenResponseOverride?: (
    code: string,
  ) => Promise<undefined | Record<string, unknown>>;
}

export interface MockOidcServer {
  /** The bound HTTP origin, e.g. `http://127.0.0.1:<port>`. */
  origin: string;
  /** Mutate the user that the next `/userinfo` + id_token returns. */
  setUser: (user: MockOidcUser) => void;
  /** Stop the server. */
  close: () => Promise<void>;
}

/** Strip a leading `Bearer ` from an authorization header value. */
function bearerToken(value: string | undefined): string | null {
  if (!value) return null;
  const match = /^Bearer (.+)$/i.exec(value.trim());
  return match ? match[1]! : null;
}

/**
 * Boots a one-off OIDC IdP for a single test (or a `beforeAll`-scoped
 * group). The returned `origin` is what the auth server's SsoConfig
 * should use as `issuer` and discoveryEndpoint base.
 */
export async function startMockOidcIdp(
  options: MockOidcOptions,
): Promise<MockOidcServer> {
  const app = Fastify({ logger: false });
  let user = { ...options.user };

  // RSA keypair for signing id_tokens. Generated once per harness boot —
  // tests get a fresh key per test if they boot in beforeEach.
  const { privateKey: privatePem, publicKey: publicPem } = generateKeyPairSync(
    "rsa",
    { modulusLength: 2048 },
  );
  const privatePkcs8 = privatePem.export({
    type: "pkcs8",
    format: "pem",
  }) as string;
  const publicSpki = publicPem.export({
    type: "spki",
    format: "pem",
  }) as string;
  const privateKey = await importPKCS8(privatePkcs8, "RS256");
  const publicJwk = await exportJWK(
    await (
      await import("jose")
    ).importSPKI(publicSpki, "RS256", { extractable: true }),
  );
  const kid = randomUUID();
  publicJwk.alg = "RS256";
  publicJwk.use = "sig";
  publicJwk.kid = kid;

  // ── /.well-known/openid-configuration ──
  app.get("/.well-known/openid-configuration", async (_req, reply) => {
    return reply.send({
      issuer: options.issuer,
      authorization_endpoint: `${options.issuer}/authorize`,
      token_endpoint: `${options.issuer}/token`,
      jwks_uri: `${options.issuer}/jwks`,
      userinfo_endpoint: `${options.issuer}/userinfo`,
      response_types_supported: ["code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
      scopes_supported: ["openid", "email", "profile"],
      token_endpoint_auth_methods_supported: [
        "client_secret_post",
        "client_secret_basic",
      ],
      claims_supported: ["sub", "email", "email_verified", "name", "iss", "aud"],
    });
  });

  // ── /jwks ──
  app.get("/jwks", async (_req, reply) => {
    return reply.send({ keys: [publicJwk] });
  });

  // ── /authorize ──
  // Issues a one-time auth code keyed on (client_id, code) and 302s back
  // to the redirect_uri. State and PKCE are echoed verbatim — better-auth
  // manages the verifier and signs state itself.
  const codes = new Map<
    string,
    {
      clientId: string;
      redirectUri: string;
      scope: string;
      // PKCE bits; we accept S256 / plain or none.
      codeChallenge?: string;
      codeChallengeMethod?: string;
      // Tied to the user at code-issue time so swapping `setUser` between
      // /authorize and /token doesn't leak the new identity into a token
      // already mid-exchange.
      user: MockOidcUser;
    }
  >();
  app.get<{
    Querystring: {
      client_id?: string;
      redirect_uri?: string;
      scope?: string;
      state?: string;
      response_type?: string;
      code_challenge?: string;
      code_challenge_method?: string;
    };
  }>("/authorize", async (req, reply) => {
    const q = req.query;
    if (!q.client_id || !q.redirect_uri) {
      return reply.status(400).send({ error: "invalid_request" });
    }
    const code = randomUUID();
    codes.set(code, {
      clientId: q.client_id,
      redirectUri: q.redirect_uri,
      scope: q.scope ?? "openid email profile",
      codeChallenge: q.code_challenge,
      codeChallengeMethod: q.code_challenge_method,
      user: { ...user },
    });
    const target = new URL(q.redirect_uri);
    target.searchParams.set("code", code);
    if (q.state) target.searchParams.set("state", q.state);
    return reply.redirect(target.toString(), 302);
  });

  // ── /token ──
  app.post("/token", async (req, reply) => {
    // The body may arrive as form-urlencoded (default) or JSON.
    const body = req.body as Record<string, string> | undefined;
    if (!body) {
      return reply
        .status(400)
        .send({ error: "invalid_request", error_description: "no body" });
    }
    const code = body.code;
    const grantType = body.grant_type;
    if (grantType !== "authorization_code") {
      return reply.status(400).send({ error: "unsupported_grant_type" });
    }
    if (!code) {
      return reply.status(400).send({ error: "invalid_grant" });
    }
    const issued = codes.get(code);
    if (!issued) {
      return reply.status(400).send({ error: "invalid_grant" });
    }
    codes.delete(code); // one-time use

    if (options.tokenResponseOverride) {
      const override = await options.tokenResponseOverride(code);
      if (override) return reply.send(override);
    }

    const idToken = await new SignJWT({
      email: issued.user.email,
      email_verified: issued.user.emailVerified ?? true,
      name: issued.user.name,
      given_name: issued.user.given_name,
      family_name: issued.user.family_name,
      picture: issued.user.picture,
    })
      .setProtectedHeader({ alg: "RS256", kid })
      .setIssuer(options.issuer)
      .setAudience(issued.clientId)
      .setSubject(issued.user.sub)
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(privateKey);

    return reply.send({
      access_token: `mock-access-${randomUUID()}`,
      id_token: idToken,
      token_type: "Bearer",
      expires_in: 3600,
      scope: issued.scope,
    });
  });

  // ── /userinfo ──
  app.get("/userinfo", async (req, reply) => {
    const token = bearerToken(req.headers.authorization as string | undefined);
    if (!token) {
      return reply.status(401).send({ error: "invalid_token" });
    }
    return reply.send({
      sub: user.sub,
      email: user.email,
      email_verified: user.emailVerified ?? true,
      name: user.name,
      given_name: user.given_name,
      family_name: user.family_name,
      picture: user.picture,
    });
  });

  await app.register(import("@fastify/formbody"));
  await app.listen({ port: options.port, host: "127.0.0.1" });
  const address = app.server.address();
  if (!address || typeof address === "string") {
    throw new Error("Mock OIDC IdP failed to bind");
  }
  const origin = `http://127.0.0.1:${address.port}`;

  return {
    origin,
    setUser: (next) => {
      user = { ...next };
    },
    close: async () => {
      await app.close();
    },
  };
}

/**
 * Pick an unused localhost port. Naive but good enough for serial test
 * runs — vitest's `pool: "forks", singleFork: true` config in apps/auth
 * means one test file boots at a time.
 */
let portCursor = 35_000;
export function nextMockOidcPort(): number {
  return portCursor++;
}
