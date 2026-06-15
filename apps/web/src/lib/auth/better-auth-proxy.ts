/**
 * Thin-proxy utilities for forwarding apps/web's /api/auth/* routes to
 * apps/auth's better-auth handler.
 *
 * Cookie-strategy rationale:
 *   apps/web's edge middleware reads `access_token` and verifies it as an
 *   RS256 JWT against apps/auth's JWKS. better-auth's session cookie
 *   (`better-auth.session_token`) is opaque — useless for JWT verification.
 *   Every sign-in / refresh path here MUST mint a JWT via better-auth's
 *   `/api/auth/token` endpoint (using the freshly-issued session cookies)
 *   and set it as the `access_token` cookie alongside better-auth's own
 *   session cookie. The session cookie is forwarded transparently via
 *   Set-Cookie pass-through so better-auth's own client SDK keeps working.
 */

import { NextResponse } from "next/server";

import { logger } from "@/lib/logger";

const ACCESS_TOKEN_MAX_AGE = 1800; // 30 minutes — matches setAccessTokenCookie

export function getAuthAppUrl(): string {
  const url = process.env.AUTH_APP_URL;
  if (!url) throw new Error("AUTH_APP_URL is not configured");
  return url.replace(/\/+$/, "");
}

export function getBetterAuthRequestOrigin(request: Request): string {
  const origin = request.headers.get("origin");
  if (origin) return origin;
  return new URL(request.url).origin;
}

export function buildBetterAuthProxyHeaders(
  request: Request,
  headers: HeadersInit,
): Headers {
  const nextHeaders = new Headers(headers);
  nextHeaders.set("origin", getBetterAuthRequestOrigin(request));
  return nextHeaders;
}

export function isSecureCookie(): boolean {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL;
  if (baseUrl?.startsWith("https://")) return true;
  return (
    process.env.NODE_ENV === "production" && !baseUrl?.startsWith("http://")
  );
}

/**
 * Forward every Set-Cookie header from `upstream` onto `target`.
 * Uses `getSetCookie()` so multiple cookies survive (the default
 * `Headers.forEach` joins on ", " which mangles Expires=Wed, ...).
 */
export function forwardSetCookies(
  upstream: Response,
  target: NextResponse,
): NextResponse {
  // Cast: getSetCookie was added in Node 19 / undici and is present on the
  // Response.headers shipped by Next.js; the lib.dom typings still don't
  // declare it on the base Headers type.
  const headers = upstream.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const setCookies = headers.getSetCookie?.() ?? [];
  for (const cookie of setCookies) {
    target.headers.append("set-cookie", cookie);
  }
  return target;
}

/**
 * Build the `Cookie` request header value from an array of upstream
 * Set-Cookie strings. Strips attributes (Path, HttpOnly, Expires, ...).
 */
export function buildCookieHeader(setCookies: string[]): string {
  return setCookies
    .map((c) => c.split(";")[0])
    .filter(Boolean)
    .join("; ");
}

/**
 * Issue a fresh JWT for the better-auth session represented by `cookieHeader`.
 *
 * Returns the token string on success; null when the upstream `/api/auth/token`
 * call fails (no session, server error, network failure). Callers decide
 * whether a missing JWT should fail the request — sign-in MUST fail, refresh
 * MAY be silently a no-op so the client retries on its next 401.
 */
export async function fetchJwtFromSession(
  cookieHeader: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const url = `${getAuthAppUrl()}/api/auth/token`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: { Cookie: cookieHeader },
      signal: signal ?? AbortSignal.timeout(10_000),
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const body = (await res.json().catch(() => null)) as {
    token?: string;
  } | null;
  return typeof body?.token === "string" && body.token.length > 0
    ? body.token
    : null;
}

/**
 * Set the `access_token` cookie carrying the RS256 JWT minted by
 * better-auth. Mirrors setAuthTokenCookies() but writes only the JWT cookie
 * — better-auth's session cookie is set separately via Set-Cookie forwarding.
 *
 * IMPLEMENTATION NOTE: we append the cookie directly via `headers.append(...)`
 * instead of `response.cookies.set(...)`. The Next.js cookies API serialises
 * its in-memory jar back onto the response on read, which clobbers any
 * `set-cookie` headers we previously appended via `forwardSetCookies(...)`.
 * That silently dropped better-auth's `better-auth.session_token` cookie on
 * the floor, breaking every downstream caller that needs a real better-auth
 * session (org switch, refresh, password change). Appending raw is safe
 * because nothing else in the response chain reads `response.cookies` after
 * us — callers always return immediately.
 */
export function setAccessTokenCookie(
  response: NextResponse,
  token: string,
  maxAge: number = ACCESS_TOKEN_MAX_AGE,
): NextResponse {
  const attrs = [
    `access_token=${token}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (isSecureCookie()) {
    attrs.push("Secure");
  }
  response.headers.append("set-cookie", attrs.join("; "));
  return response;
}

/**
 * Forward an upstream JSON response to the caller verbatim, preserving status
 * code, body, and Set-Cookie headers. Used when sign-in / sign-up returns an
 * error — the better-auth error envelope (`{ message, code, ... }`) is
 * surfaced so the UI can render the same copy it sees from direct calls.
 */
export async function passThroughJson(
  upstream: Response,
): Promise<NextResponse> {
  const text = await upstream.text();
  let body: unknown;
  try {
    body = text.length ? JSON.parse(text) : null;
  } catch {
    body = { error: "upstream_parse_error" };
  }
  const res = NextResponse.json(body, { status: upstream.status });
  return forwardSetCookies(upstream, res);
}

/**
 * Best-effort sign-out at apps/auth using the upstream better-auth session
 * cookie. Used when a route succeeds at `/sign-in/email` but then fails
 * downstream (JWT mint failure, post-success policy rejection, etc.) — we
 * don't want the upstream `sessions` row to outlive the failed login by 30
 * days while the browser holds no cookie. Failures are logged but never
 * thrown; callers continue with their own error response. 5s timeout so a
 * stalled apps/auth can't block the parent's failure path.
 *
 * `logTag` should match the calling route's tag (e.g. `[auth/login]`,
 * `[admin/login]`, `[auth/invite]`) so log lines stay attributable.
 */
export async function signOutSilently(
  cookieHeader: string,
  logTag: string,
): Promise<void> {
  try {
    await fetch(`${getAuthAppUrl()}/api/auth/sign-out`, {
      method: "POST",
      headers: { cookie: cookieHeader },
      signal: AbortSignal.timeout(5_000),
    });
  } catch (err) {
    logger.warn(
      { err: String(err) },
      `${logTag} silent sign-out after failure failed`,
    );
  }
}
