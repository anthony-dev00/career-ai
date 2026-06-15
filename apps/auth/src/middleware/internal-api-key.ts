import * as crypto from "node:crypto";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { config } from "../config";

/**
 * Constant-time string comparison to prevent timing-side-channel leaks.
 * Operates on UTF-8 buffers so byte length is compared, not UTF-16 code units.
 */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.byteLength !== bufB.byteLength) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Middleware that validates the X-Internal-Key header for service-to-service calls.
 * Register this as a preHandler on `/internal/*` routes.
 */
export async function verifyInternalApiKey(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const key = request.headers["x-internal-key"];

  if (!key || typeof key !== "string" || !safeEqual(key, config.INTERNAL_API_KEY)) {
    request.log.warn(
      { ip: request.ip },
      "Unauthorized internal API access attempt",
    );
    return reply.code(401).send({ error: "Unauthorized" });
  }
}

/**
 * Register internal API key validation on all /internal/* routes.
 */
export function registerInternalApiKeyHook(app: FastifyInstance) {
  app.addHook("onRoute", (routeOptions) => {
    if (routeOptions.url.startsWith("/internal")) {
      const existing = routeOptions.preHandler;
      const handlers = Array.isArray(existing)
        ? existing
        : existing
          ? [existing]
          : [];
      routeOptions.preHandler = [verifyInternalApiKey, ...handlers];
    }
  });
}
