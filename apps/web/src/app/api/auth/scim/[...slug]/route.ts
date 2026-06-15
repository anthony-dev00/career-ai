import { NextResponse } from "next/server";

import { forwardSetCookies, getAuthAppUrl } from "@/lib/auth/better-auth-proxy";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { logger } from "@/lib/logger";

/**
 * Catch-all proxy for `/api/auth/scim/*` to apps/auth's better-auth handler.
 *
 * The `@better-auth/scim` plugin lives on apps/auth. This route forwards every
 * SCIM management endpoint and SCIM v2 IdP-facing endpoint to the auth service
 * with the original request shape preserved:
 *
 *   Management surface (called by the org-admin SCIM panel; session-cookie auth):
 *     - GET  /scim/list-provider-connections
 *     - GET  /scim/get-provider-connection?providerId=...
 *     - POST /scim/generate-token
 *     - POST /scim/delete-provider-connection
 *
 *   SCIM v2 surface (called by IdPs like Okta/Azure AD; bearer-token auth):
 *     - GET/POST/PUT/PATCH/DELETE /scim/v2/Users
 *     - GET/PUT/PATCH/DELETE      /scim/v2/Users/:id
 *     - (other SCIM 2.0 resources as exposed by the plugin)
 *
 * Why a thin proxy and not a direct hit on apps/auth: in our deployment apps/
 * auth may be a Kubernetes-internal service with no public ingress. IdPs only
 * see apps/web's hostname; this route bridges the gap. Whether or not apps/auth
 * is publicly routable, the catch-all keeps the `${WEB_APP_URL}/api/auth/scim/*`
 * URL stable as the IdP-facing SCIM base URL.
 *
 * Hygiene mirrored from `/api/auth/login`:
 *   - Forwards body + content-type for state-changing methods
 *   - Forwards `cookie` (better-auth session cookie for management endpoints)
 *   - Forwards `authorization` (bearer token for SCIM v2 endpoints)
 *   - Forwards `x-forwarded-for` and `user-agent`
 *   - Propagates upstream Set-Cookie via `getSetCookie()` (multi-cookie safe)
 *   - Returns upstream status, body, and content-type verbatim
 *
 * The proxy carries no SCIM logic — every authorization/validation decision
 * stays in the @better-auth/scim plugin and the apps/auth `hooks.before`
 * middleware that guards `/scim/generate-token`.
 */

const FORWARDED_REQUEST_HEADERS = [
  "content-type",
  "accept",
  "authorization",
  "user-agent",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
] as const;

type RouteContext = {
  params: Promise<{ slug: string[] }>;
};

function buildSafeSubPath(slug: string[]): string | null {
  if (!Array.isArray(slug) || slug.length === 0) return "";

  const encodedSegments: string[] = [];
  for (const segment of slug) {
    if (
      !segment ||
      segment === "." ||
      segment === ".." ||
      segment.includes("/") ||
      segment.includes("\\")
    ) {
      return null;
    }
    encodedSegments.push(encodeURIComponent(segment));
  }

  return encodedSegments.join("/");
}

async function proxy(
  request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  try {
    const { slug } = await context.params;
    const subPath = buildSafeSubPath(slug);
    if (subPath == null) {
      return NextResponse.json(
        { error: "Invalid SCIM path." },
        { status: 400 },
      );
    }
    const incomingUrl = new URL(request.url);
    const upstreamUrl = `${getAuthAppUrl()}/api/auth/scim/${subPath}${incomingUrl.search}`;

    const headers = new Headers();
    for (const name of FORWARDED_REQUEST_HEADERS) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const cookieHeader = request.headers.get("cookie");
    if (cookieHeader) headers.set("cookie", cookieHeader);

    const method = request.method.toUpperCase();
    const hasBody = method !== "GET" && method !== "HEAD";

    // Stream the request body straight to the upstream fetch instead of
    // buffering with `arrayBuffer()`. SCIM v2 bulk requests from IdPs can
    // be megabytes; buffering them in serverless memory both adds latency
    // and risks tripping the function memory limit. `duplex: "half"` is
    // required by the WHATWG Streams spec when the body is a ReadableStream
    // (Node ≥18.x supports it).
    const requestInit: RequestInit & { duplex?: "half" } = {
      method,
      headers,
      // Forwarded SCIM v2 IdP requests can be larger than typical auth
      // calls; 15s gives plenty of room without leaving the route hung.
      signal: AbortSignal.timeout(15_000),
    };
    if (hasBody && request.body) {
      requestInit.body = request.body;
      requestInit.duplex = "half";
    }

    let upstream: Response;
    try {
      upstream = await fetch(upstreamUrl, requestInit);
    } catch (err) {
      logger.error(
        { err, path: subPath, method },
        "[auth/scim] upstream network error",
      );
      return NextResponse.json(
        { error: "Authentication service unavailable. Please try again." },
        { status: 503 },
      );
    }

    // Stream the upstream body straight back to the client. NextResponse
    // accepts a ReadableStream as body (passes the bytes through without
    // buffering). Falls back to a null body on 204 / HEAD where upstream
    // omits the body entirely.
    const contentType = upstream.headers.get("content-type") ?? "";
    const res = new NextResponse(upstream.body, {
      status: upstream.status,
      headers: contentType ? { "content-type": contentType } : undefined,
    });
    forwardSetCookies(upstream, res);
    return res;
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to reach SCIM service.",
      logTag: "[auth/scim]",
    });
  }
}

export async function GET(request: Request, context: RouteContext) {
  return proxy(request, context);
}

export async function POST(request: Request, context: RouteContext) {
  return proxy(request, context);
}

export async function PUT(request: Request, context: RouteContext) {
  return proxy(request, context);
}

export async function PATCH(request: Request, context: RouteContext) {
  return proxy(request, context);
}

export async function DELETE(request: Request, context: RouteContext) {
  return proxy(request, context);
}
