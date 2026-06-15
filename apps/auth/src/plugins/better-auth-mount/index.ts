import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from "fastify";
import fp from "fastify-plugin";
import { auth } from "../../lib/better-auth";

function serializeRequestBody(
  request: FastifyRequest,
): string | URLSearchParams | undefined {
  if (
    request.method === "GET" ||
    request.method === "HEAD" ||
    request.body === undefined ||
    request.body === null
  ) {
    return undefined;
  }

  if (typeof request.body === "string") {
    return request.body;
  }

  const contentType = request.headers["content-type"] ?? "";
  if (
    typeof contentType === "string" &&
    contentType.includes("application/x-www-form-urlencoded") &&
    typeof request.body === "object"
  ) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(
      request.body as Record<string, unknown>,
    )) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        for (const item of value) params.append(key, String(item));
      } else {
        params.set(key, String(value));
      }
    }
    return params;
  }

  return JSON.stringify(request.body);
}

/**
 * Mounts better-auth as a catch-all handler at /api/auth/*.
 *
 * Adapter: Fastify uses Node-style req/reply; better-auth uses Fetch API
 * Request/Response. We build a Fetch Request from the Fastify request,
 * call auth.handler, and translate the Response back (status + headers + body).
 */
const betterAuthMount: FastifyPluginAsync = async (app) => {
  app.route({
    method: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    url: "/api/auth/*",
    async handler(request: FastifyRequest, reply: FastifyReply) {
      const host = request.headers.host ?? "localhost";
      const url = new URL(request.url, `${request.protocol}://${host}`);

      const headers = new Headers();
      for (const [key, value] of Object.entries(request.headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
          for (const v of value) headers.append(key, v);
        } else if (typeof value === "string") {
          headers.set(key, value);
        } else if (typeof value === "number") {
          headers.set(key, String(value));
        }
      }

      const init: RequestInit = { method: request.method, headers };
      const requestBody = serializeRequestBody(request);
      if (requestBody !== undefined) init.body = requestBody;

      const response = await auth.handler(new Request(url.toString(), init));

      reply.status(response.status);
      // Set-Cookie must be emitted as separate headers; Fetch `Headers.forEach`
      // concatenates with ", " which breaks cookies containing commas in
      // Expires/Max-Age (e.g. "Expires=Wed, 24 Apr 2026 ...").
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
      const body = await response.text();
      return reply.send(body.length ? body : undefined);
    },
  });
};

export const betterAuthMountPlugin = fp(betterAuthMount, {
  name: "better-auth-mount",
});
