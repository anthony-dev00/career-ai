/**
 * Internal-secret middleware for apps/ai HTTP routes.
 *
 * apps/ai's workflow + image-regen endpoints accept `userId` and
 * `organizationId` from the request body and trust them — anyone able to
 * reach the port could otherwise trigger arbitrary tenant work. This
 * middleware mirrors the apps/service Python `verify_internal_secret`
 * dependency: every request must carry the `x-internal-secret` header
 * matching the `INTERNAL_SECRET` env var on the server.
 *
 * Status codes
 *   - 500 when INTERNAL_SECRET is unset on the server. This is a
 *     configuration failure, not an auth failure — surfacing it as 403
 *     would mask the real bug behind a "looks like the caller is wrong"
 *     response.
 *   - 403 when the header is missing or doesn't match.
 *
 * Routes that should NOT use this middleware
 *   - /api/inngest/* — Inngest signs its requests with its own signing
 *     key; the Inngest handler verifies that signature itself.
 *   - /api/health (if/when added) — load-balancer probes shouldn't need
 *     the internal secret.
 *
 * The shape mirrors apps/service/middleware/internal_secret.py exactly so
 * a single secret-rotation procedure works for both services.
 */
import { Buffer } from "node:buffer";
import { timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";

/**
 * Constant-time string compare. Mirrors apps/service's `secrets.compare_digest`.
 * Length-equality short-circuit is itself observable, but the secret length is
 * a public-by-design invariant set at deploy time — what we protect is the
 * byte content.
 */
function safeStringEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  return timingSafeEqual(aBuf, bBuf);
}

/**
 * Hard fail at server startup if INTERNAL_SECRET is unset.
 *
 * The per-request 500 in `verifyInternalSecret()` is fine as defense-in-depth,
 * but if the operator forgot to set the secret entirely we want the process to
 * refuse to boot — not silently serve a port that returns 500s on every
 * authenticated route while the unauthenticated routes (image proxies, public
 * health, etc.) still respond happily. A misconfigured-but-listening service
 * is more dangerous than one that fails closed at start.
 *
 * Call this once at module top of apps/ai's entry (Mastra index). It throws,
 * Mastra dev / production runtime crashes before `serve()` binds.
 */
export function assertInternalSecretConfigured(): void {
  const secret = process.env.INTERNAL_SECRET;
  if (!secret) {
    throw new Error(
      "INTERNAL_SECRET not configured. Refusing to start apps/ai — set " +
        "INTERNAL_SECRET in apps/ai/.env (matching apps/web/.env) before " +
        "starting the dev server. This is enforced at boot to prevent an " +
        "exposed unauthenticated surface from accidentally going live.",
    );
  }
  if (secret.length < 32) {
    throw new Error(
      `INTERNAL_SECRET is too short (${secret.length} chars). Generate a new ` +
        "one with `openssl rand -hex 32` (64 hex chars).",
    );
  }
}

export function verifyInternalSecret(): MiddlewareHandler {
  return async (c, next) => {
    const expected = process.env.INTERNAL_SECRET;
    if (!expected) {
      // Defense in depth: assertInternalSecretConfigured() above should have
      // already crashed the process at boot. If we somehow get here (env
      // unset between boot and request), still refuse the request hard.
      return c.json({ error: "INTERNAL_SECRET not configured" }, 500);
    }
    const provided = c.req.header("x-internal-secret") ?? "";
    if (!safeStringEquals(provided, expected)) {
      return c.json({ error: "Forbidden" }, 403);
    }
    await next();
  };
}
