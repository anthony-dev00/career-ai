// Sentry must be imported before any other module so its instrumentation can
// patch HTTP / runtime hooks at load time.
import "./instrument";

import Fastify, { type FastifyBaseLogger } from "fastify";
import * as Sentry from "@sentry/node";
import cors from "@fastify/cors";
import formbody from "@fastify/formbody";
import rateLimit from "@fastify/rate-limit";
import cookie from "@fastify/cookie";
import { config } from "./config";
import { logger } from "./lib/logger";
import { auth } from "./lib/better-auth";
import { redis, disconnectRedis, REDIS_PREFIX } from "./lib/redis";
import { registerInternalApiKeyHook, safeEqual } from "./middleware/internal-api-key";
import { healthPlugin } from "./plugins/health/index";
import { orgLookupPlugin } from "./plugins/org-lookup/index";
import { betterAuthMountPlugin } from "./plugins/better-auth-mount/index";
import { domainsPlugin } from "./plugins/domains/index";
import { auditPlugin } from "./plugins/audit/index";
import { registerCertificateExpiryCron } from "./lib/jobs/certificate-expiry-check";
import { registerSseTicketCleanupCron } from "./lib/jobs/sse-ticket-cleanup";

async function buildApp() {
  const app = Fastify({
    loggerInstance: logger as unknown as FastifyBaseLogger,
    trustProxy: config.NODE_ENV === "production",
    requestTimeout: 30_000,
  });

  // Wires Sentry's onError hook into Fastify; no-op when SENTRY_DSN is unset.
  Sentry.setupFastifyErrorHandler(app);

  // ── Core plugins ────────────────────────────────────────

  // Parse application/x-www-form-urlencoded bodies — required for SAML
  // ACS and SLO endpoints where IdPs POST form-encoded SAMLResponse/SAMLRequest.
  await app.register(formbody);

  const extraOrigins = config.TRUSTED_ORIGINS
    ? config.TRUSTED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  const allowedOrigins = [config.WEB_APP_URL, ...extraOrigins];

  await app.register(cors, {
    origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });

  await app.register(rateLimit, {
    max: 100,
    timeWindow: "1 minute",
    keyGenerator: (request) => request.ip,
    nameSpace: REDIS_PREFIX.RATE_LIMIT,
    skipOnError: true, // fail-open: skip rate-limit on Redis error rather than returning 500; see redis.ts retryStrategy for reconnect logic
    allowList: (request) => {
      // Internal calls bypass rate limit (timing-safe comparison)
      const key = request.headers["x-internal-key"];
      return typeof key === "string" && safeEqual(key, config.INTERNAL_API_KEY);
    },
    // Use Redis store if available — shared across instances
    ...(redis ? { redis } : {}),
  });

  // Cookie signing secret — require explicit value in production to keep
  // cookie-signing and internal-API-key security domains separate.
  let cookieSecret = config.COOKIE_SIGNING_SECRET;
  if (!cookieSecret) {
    if (config.NODE_ENV === "production") {
      throw new Error("COOKIE_SIGNING_SECRET is required in production");
    }
    logger.warn("COOKIE_SIGNING_SECRET not set — falling back to INTERNAL_API_KEY (non-production only)");
    cookieSecret = config.INTERNAL_API_KEY;
  }

  await app.register(cookie, {
    secret: cookieSecret,
  });

  // ── Internal API key hook for /internal/* routes ────────
  registerInternalApiKeyHook(app);

  // ── Plugins ─────────────────────────────────────────────
  await app.register(healthPlugin);
  await app.register(orgLookupPlugin);
  await app.register(betterAuthMountPlugin);

  // Public JWKS alias: expose better-auth's JWKS at the canonical
  // `/.well-known/jwks.json` so external token consumers (apps/web middleware,
  // third-party verifiers) hit the standard well-known URL. better-auth's JWT
  // plugin serves the same payload at `/api/auth/jwks`; this thin proxy
  // preserves the public contract.
  app.get("/.well-known/jwks.json", async (_req, reply) => {
    const response = await auth.handler(
      new Request(
        new URL("/api/auth/jwks", config.BETTER_AUTH_URL).toString(),
        { method: "GET" },
      ),
    );
    reply.status(response.status);
    // JWKS is public and shouldn't set cookies in practice, but apply the
    // same defensive Set-Cookie handling as the better-auth mount adapter:
    // Fetch `Headers.forEach` concatenates duplicate headers with ", " which
    // breaks cookies containing commas in Expires/Max-Age (e.g.
    // "Expires=Wed, 24 Apr 2026 ..."). `getSetCookie()` returns each
    // Set-Cookie as a separate string so `reply.raw.setHeader` can emit them
    // as a proper array.
    const setCookies = (
      response.headers as Headers & { getSetCookie(): string[] }
    ).getSetCookie();
    for (const [key, value] of response.headers) {
      if (key.toLowerCase() === "set-cookie") continue;
      reply.header(key, value);
    }
    if (setCookies.length) {
      reply.raw.setHeader("set-cookie", setCookies);
    }
    return reply.send(await response.text());
  });

  // ── Sentry user tagging ─────────────────────────────────
  //
  // Tag the active Sentry scope with the authenticated user so any error
  // captured during the request carries identity context. better-auth runs
  // OUTSIDE Fastify's request lifecycle (the mount plugin pipes raw Fetch
  // Request straight to `auth.handler`), so there is no Fastify decorator
  // populating `request.session`. We do a best-effort `auth.api.getSession`
  // lookup on requests that actually carry a session cookie — the lookup is
  // a single Prisma query the rest of the app already pays for downstream,
  // and we skip it entirely for unauthenticated traffic (health checks,
  // JWKS, etc.).
  //
  // Errors here are swallowed: this is purely observability scaffolding,
  // never a request-blocker.
  app.addHook("onRequest", async (request) => {
    const cookieHeader = request.headers.cookie;
    if (typeof cookieHeader !== "string" || cookieHeader.length === 0) {
      Sentry.setUser(null);
      return;
    }
    // Cheap pre-check — better-auth's session cookie carries this exact
    // suffix. Skip the DB lookup on requests that obviously can't have one.
    if (!cookieHeader.includes("better-auth.session_token")) {
      Sentry.setUser(null);
      return;
    }
    try {
      const headers = new Headers();
      headers.set("cookie", cookieHeader);
      const session = await auth.api.getSession({ headers });
      if (session?.user) {
        // organization not exposed on this session shape — middleware in
        // apps/web reads it from JWT claims instead. Follow-up: surface
        // organization on the auth-app session payload too.
        Sentry.setUser({
          id: session.user.id,
          email: session.user.email,
          ip_address: request.ip,
        });
      } else {
        Sentry.setUser(null);
      }
    } catch {
      // Best-effort only — never let observability scaffolding break a request.
      Sentry.setUser(null);
    }
  });

  await app.register(domainsPlugin);
  // Clever and ClassLink flow through @better-auth/sso's `genericOAuth`
  // registration in `lib/better-auth.ts` (mounted at /api/auth/sign-in/oauth2
  // and /api/auth/oauth2/callback/<providerId>). SAML flows through
  // @better-auth/sso (`/api/auth/sso/saml2/sp/{metadata,acs,slo}/:id`). SCIM
  // flows through @better-auth/scim mounted by `lib/better-auth.ts`
  // (`/api/auth/scim/{generate-token,list-provider-connections,...}` and
  // `/api/auth/scim/v2/Users`). Cert admin lives in apps/web
  // (`apps/web/src/lib/sso/certificate-ops.ts`).
  await app.register(auditPlugin);

  return app;
}

async function start() {
  let app: Awaited<ReturnType<typeof buildApp>>;

  try {
    app = await buildApp();
    await app.listen({ port: config.AUTH_PORT, host: config.AUTH_HOST });
    logger.info(
      `Auth service listening on http://${config.AUTH_HOST}:${config.AUTH_PORT}`,
    );

    // Start scheduled jobs
    registerCertificateExpiryCron();
    registerSseTicketCleanupCron();
  } catch (err) {
    logger.error(err, "Failed to start auth service");
    process.exit(1);
  }

  // Graceful shutdown
  const signals: NodeJS.Signals[] = ["SIGINT", "SIGTERM"];
  for (const signal of signals) {
    process.on(signal, async () => {
      logger.info(`Received ${signal}, shutting down gracefully...`);
      try {
        await disconnectRedis();
        await app.close();
        logger.info("Shutdown complete");
        process.exit(0);
      } catch (err) {
        logger.error(err, "Error during graceful shutdown");
        process.exit(1);
      }
    });
  }
}

// Export for testing
export { buildApp };

// Only start when this file is the process entry point, not when imported.
// Comparing import.meta.url to the resolved argv[1] URL is the idiomatic ESM
// way — avoids false positives from string-suffix matching or VITEST checks.
import { pathToFileURL } from "node:url";
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  start();
}
