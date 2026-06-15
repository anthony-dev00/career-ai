import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify, createRemoteJWKSet, errors as joseErrors } from "jose";
import * as Sentry from "@sentry/nextjs";

// AdminRole duplicated here — cannot import @thorneai/db in Edge runtime.
type AdminRole =
  | "OWNER"
  | "ADMIN"
  | "CONTENT_MANAGER"
  | "ACCOUNT_MANAGER"
  | "SUPPORT";

const ADMIN_ROLES: readonly AdminRole[] = [
  "OWNER",
  "ADMIN",
  "CONTENT_MANAGER",
  "ACCOUNT_MANAGER",
  "SUPPORT",
];

function parseAdminRole(value: unknown): AdminRole | undefined {
  return typeof value === "string" && ADMIN_ROLES.includes(value as AdminRole)
    ? (value as AdminRole)
    : undefined;
}

const ROUTE_ROLE_REQUIREMENTS: Record<string, AdminRole[]> = {
  "/admin/settings": ["OWNER", "ADMIN"],
  "/admin/curriculum": ["OWNER", "ADMIN", "CONTENT_MANAGER"],
  "/admin/work-simulations": ["OWNER", "ADMIN", "CONTENT_MANAGER"],
  "/admin/organizations": ["OWNER", "ADMIN", "ACCOUNT_MANAGER", "SUPPORT"],
  "/admin/students": ["OWNER", "ADMIN", "ACCOUNT_MANAGER", "SUPPORT"],
};

// Cookie names — duplicated from lib/auth/cookies.ts because middleware runs
// in the Edge runtime and cannot import next/headers-based modules.
const ACCESS_TOKEN_COOKIE = "access_token";
// Legacy `refresh_token` cookie kept ONLY for clearing on logout — better-auth
// manages session lifecycle internally via its own session cookie. Refresh is
// driven by forwarding the entire request cookie header to apps/web's own
// /api/auth/refresh route handler, which in turn talks to apps/auth.
const REFRESH_TOKEN_COOKIE = "refresh_token";
const LEGACY_USER_COOKIE = "user_token";
// Legacy HS256 admin_token cookie. The constant is kept ONLY as a name to
// clear on logout and on auth failures so browsers that still hold a stale
// HS256 cookie drop it on next interaction. No middleware path reads its
// value.
const LEGACY_ADMIN_COOKIE = "admin_token";

/**
 * Exact better-auth session cookie names. The default cookie is
 * `better-auth.session_token`; with `useSecureCookies=true` better-auth
 * prepends the `__Secure-` browser prefix. We match on this exact pair
 * rather than a suffix — a third-party cookie named e.g.
 * `acme.session_token` would otherwise trigger our refresh path on every
 * request that browser sends to apps/web.
 */
const BETTER_AUTH_SESSION_COOKIE_NAMES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
] as const;

/**
 * Detect whether the incoming request carries a better-auth session cookie.
 * The /api/auth/refresh route would return 401 without one, and we'd rather
 * skip the localhost hop entirely in that case.
 */
function hasBetterAuthSessionCookie(req: NextRequest): boolean {
  for (const name of BETTER_AUTH_SESSION_COOKIE_NAMES) {
    if (req.cookies.get(name)) return true;
  }
  return false;
}

/** Matches the logic in lib/auth/cookies.ts isSecure(). */
function isSecure(): boolean {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL;
  if (baseUrl?.startsWith("https://")) return true;
  return (
    process.env.NODE_ENV === "production" && !baseUrl?.startsWith("http://")
  );
}

const PUBLIC_API_PATHS = ["/api/interview/elevenlabs/webhooks"];

// Public auth pages where an already-authenticated visitor should be bounced
// straight to the dashboard. If the access token is expired but a better-auth
// session is still alive, the same refresh plumbing used by USER_PROTECTED_PATHS
// runs and the refreshed Set-Cookie rides on the redirect.
const AUTH_REDIRECT_IF_AUTHED_PATHS = ["/auth/signin", "/auth/signup"];

// Admin-side auth pages — same redirect-if-authed semantics, but redirect
// happens only when the token is admin. A signed-in *non-admin* user is
// allowed to render the form (they may have separate admin credentials).
const ADMIN_AUTH_REDIRECT_IF_AUTHED_PATHS = ["/admin/login", "/admin/signup"];

/**
 * Same-origin callback URL validator. Returns the path if it's a safe relative
 * path, null otherwise. Blocks `//evil.example` open-redirect tricks.
 */
function safeCallbackUrl(req: NextRequest): string | null {
  const cb = req.nextUrl.searchParams.get("callbackUrl");
  if (!cb) return null;
  // Reject absolute URLs, protocol-relative URLs, and the WHATWG
  // backslash-normalisation bypass (/\evil.com → //evil.com → evil.com host).
  if (!cb.startsWith("/") || cb.startsWith("//") || cb.startsWith("/\\")) {
    return null;
  }
  return cb;
}

const USER_PROTECTED_PATHS = [
  "/dashboard",
  "/cv",
  "/speech",
  "/simulations",
  "/interview",
  "/usage",
  "/portfolio",
  "/class",
  "/notifications",
  "/curriculum",
  "/account",
  "/api/credits",
  "/api/simulations",
  "/api/interview",
  "/api/speech",
  "/api/cv",
  "/api/curriculum",
  "/api/usage",
  "/api/portfolio",
  "/api/class",
  "/api/notifications",
  "/api/tour",
];

// Page paths: exact match for login/signup, prefix match for /admin/invite/ (covers [token] segment)
const ADMIN_PUBLIC_EXACT_PATHS = ["/admin/login", "/admin/signup"];
const ADMIN_PUBLIC_PREFIX_PATHS = ["/admin/invite/"];

// API paths: exact match only — prefix matching risks exposing unintended routes
const ADMIN_API_PUBLIC_PATHS = [
  "/api/admin/login",
  "/api/admin/signup",
  "/api/admin/invite/accept",
];

// User and admin auth — RS256 via JWKS from apps/auth. Admin tokens are
// RS256 access tokens with an `isAdmin: true` claim. PRINT_SECRET (or
// THORNEAI_SECRET fallback) is used for the print-service `x-print-secret`
// header — separate concern handled by `lib/server/print-secret.ts`.
/** Normalize issuer: strip trailing slash so jose's strict comparison matches. */
function getJwtIssuer(): string {
  const raw = process.env.AUTH_APP_URL ?? "";
  return raw.endsWith("/") ? raw.slice(0, -1) : raw;
}

function getJwtAudience(): string {
  return process.env.JWT_AUDIENCE ?? "thorneai";
}

let userJWKS: ReturnType<typeof createRemoteJWKSet> | null = null;
function getUserJWKS() {
  if (userJWKS) return userJWKS;
  const authAppUrl = process.env.AUTH_APP_URL;
  if (!authAppUrl) return null;
  userJWKS = createRemoteJWKSet(new URL("/.well-known/jwks.json", authAppUrl));
  return userJWKS;
}

const matchPrefix = (pathname: string, prefixes: string[]) =>
  prefixes.some((prefix) => pathname.startsWith(prefix));

const matchExact = (pathname: string, paths: string[]) =>
  paths.some((p) => pathname === p);

const isApiPath = (pathname: string) => pathname.startsWith("/api");

function redirectWithReason(
  req: NextRequest,
  targetPath: string,
  reason?: string,
) {
  const url = req.nextUrl.clone();
  url.pathname = targetPath;
  url.searchParams.set("callbackUrl", req.nextUrl.pathname);
  if (reason) url.searchParams.set("reason", reason);
  return NextResponse.redirect(url);
}

function clearLegacyCookies(response: NextResponse): NextResponse {
  response.cookies.delete(LEGACY_USER_COOKIE);
  return response;
}

function clearAllUserCookies(response: NextResponse): NextResponse {
  response.cookies.delete({ name: ACCESS_TOKEN_COOKIE, path: "/" });
  response.cookies.delete({ name: REFRESH_TOKEN_COOKIE, path: "/" });
  // Refresh token was briefly scoped to "/api/auth" in older builds; clear that too.
  response.cookies.delete({ name: REFRESH_TOKEN_COOKIE, path: "/api/auth" });
  response.cookies.delete({ name: LEGACY_USER_COOKIE, path: "/" });
  // Also clear the retired HS256 admin cookie if the browser still holds
  // one. Safe no-op otherwise.
  response.cookies.delete({ name: LEGACY_ADMIN_COOKIE, path: "/" });
  return response;
}

// ── Proactive refresh ─────────────────────────────────────────────
//
// Standard pattern used by Auth0, Firebase, Okta:
//  - If token is valid AND not expiring soon → pass through (hot path).
//  - If token is valid BUT expiring within REFRESH_AHEAD_SEC → pass through
//    immediately (request succeeds with still-valid token) and piggyback
//    new tokens on the response via Set-Cookie. Next request uses fresh tokens.
//  - If token is fully expired → reactive refresh (rare — only happens if user
//    was idle longer than the access token TTL minus the refresh-ahead window).
//
// This eliminates the concurrent-refresh race condition entirely: the old token
// is still valid while the refresh happens, so there is never a window where
// multiple requests compete to refresh the same expired token.

/** Refresh the token if it expires within this many seconds. */
const REFRESH_AHEAD_SEC = 5 * 60; // 5 minutes

// ── Cluster-safe refresh dedup ───────────────────────────────────
//
// The previous implementation kept an in-memory Map keyed by the better-auth
// session cookie value. That worked on a single-pod deploy but failed in
// Kubernetes: each pod's Map is local, so two pods can each fire their own
// refresh round-trip for the same session. better-auth's session-rotation
// may treat the second as a token-reuse attack and revoke the family.
//
// The fix lives in apps/web's own /api/auth/refresh route handler (Node
// runtime, can use ioredis). Middleware now delegates to that handler over
// a localhost fetch — the route's Redis SETNX lock ensures only one pod
// fires the upstream get-session+token pair per session per ~5 seconds.

// TokenStatus carries the `isAdmin` claim alongside `sub` so the admin-
// routes branch can accept RS256 access tokens minted by better-auth with
// `isAdmin: true`. The user-routes branch ignores `isAdmin`.
type TokenStatus =
  | {
      status: "valid";
      sub: string;
      email: string | undefined;
      organizationId: string | undefined;
      isAdmin: boolean;
      adminRole: AdminRole | undefined;
      adminRoleClaimPresent: boolean;
      expiringSoon: false;
    }
  | {
      status: "valid";
      sub: string;
      email: string | undefined;
      organizationId: string | undefined;
      isAdmin: boolean;
      adminRole: AdminRole | undefined;
      adminRoleClaimPresent: boolean;
      expiringSoon: true;
    }
  | { status: "expired" }
  | { status: "invalid" }
  | { status: "missing" };

type RefreshResult = {
  accessToken: string;
  expiresIn: number;
  setCookies: string[];
};

/**
 * Coarse-grained role gate for admin **page** routes. API routes are not
 * blocked here — real authorization stays in handlers. Tokens minted by
 * apps/auth may omit `adminRole`; in that case we allow the request so
 * server-side RBAC can load the role from Prisma. If a token explicitly
 * carries an unknown or disallowed role, fail closed.
 */
function isAdminRoleAllowedForPath(
  pathname: string,
  adminRole: AdminRole | undefined,
  adminRoleClaimPresent: boolean,
): boolean {
  for (const [routePrefix, allowedRoles] of Object.entries(
    ROUTE_ROLE_REQUIREMENTS,
  )) {
    if (pathname === routePrefix || pathname.startsWith(routePrefix + "/")) {
      if (!adminRole || !allowedRoles.includes(adminRole)) {
        return !adminRoleClaimPresent;
      }
    }
  }
  return true;
}

async function checkUserToken(req: NextRequest): Promise<TokenStatus> {
  // Read only the canonical `access_token` cookie. The legacy `user_token`
  // cookie is still being CLEARED on logout/auth-failure paths so any
  // browser that still holds it drops it — but we no longer accept it as
  // proof of identity. Removing the read path closes a small attack surface
  // (a browser holding only the legacy cookie can no longer authenticate)
  // and simplifies reasoning about which cookie carries the JWT.
  const token = req.cookies.get(ACCESS_TOKEN_COOKIE)?.value ?? null;

  if (!token) return { status: "missing" };

  const jwks = getUserJWKS();
  if (!jwks) return { status: "missing" };

  try {
    const { payload } = await jwtVerify(token, jwks, {
      algorithms: ["RS256"],
      issuer: getJwtIssuer(),
      audience: getJwtAudience(),
      clockTolerance: 30,
    });

    // Admins receive RS256 access tokens with `isAdmin: true`; those tokens
    // remain valid on user routes too, and feed the admin-routes branch's
    // acceptance path.
    // A token with valid signature but no `sub` is malformed, not expired.
    if (!payload.sub) return { status: "invalid" };

    const isAdmin = payload.isAdmin === true;
    const adminRoleClaimPresent = typeof payload.adminRole === "string";
    const adminRole = parseAdminRole(payload.adminRole);
    // Pull identity claims for Sentry.setUser. apps/auth's jwt-claims.ts
    // surfaces these on the access token; tolerate missing/malformed.
    const email =
      typeof payload.email === "string" ? payload.email : undefined;
    const organizationId =
      typeof payload.organizationId === "string"
        ? payload.organizationId
        : undefined;

    // Check if token is expiring soon
    const exp = payload.exp ?? 0;
    const now = Math.floor(Date.now() / 1000);
    const secondsUntilExpiry = exp - now;

    if (secondsUntilExpiry <= REFRESH_AHEAD_SEC) {
      return {
        status: "valid",
        sub: payload.sub,
        email,
        organizationId,
        isAdmin,
        adminRole,
        adminRoleClaimPresent,
        expiringSoon: true,
      };
    }

    return {
      status: "valid",
      sub: payload.sub,
      email,
      organizationId,
      isAdmin,
      adminRole,
      adminRoleClaimPresent,
      expiringSoon: false,
    };
  } catch (err) {
    // Only treat as "expired" (eligible for refresh) when jose confirms
    // the SIGNATURE was valid but the exp claim is past. A forged token
    // (wrong key, tampered payload) must NOT trigger the refresh path —
    // that would let an attacker probe for valid session cookies.
    if (err instanceof joseErrors.JWTExpired) {
      return { status: "expired" };
    }
    // Any other failure (wrong signature, malformed, wrong audience, etc.)
    // → invalid. The caller will redirect to login without attempting
    // a refresh — we don't want to reward forged tokens with a round-trip.
    return { status: "invalid" };
  }
}

function setTokenCookies(
  response: NextResponse,
  data: RefreshResult,
): NextResponse {
  // Only the access_token cookie is owned by apps/web. better-auth manages
  // its own session cookie via Set-Cookie on /api/auth/get-session responses
  // (forwarded by the refresh path or set directly by sign-in).
  response.cookies.set(ACCESS_TOKEN_COOKIE, data.accessToken, {
    httpOnly: true,
    secure: isSecure(),
    sameSite: "lax",
    path: "/",
    maxAge: data.expiresIn,
  });

  response.cookies.delete(LEGACY_USER_COOKIE);
  for (const cookie of data.setCookies) {
    const name = getSetCookieName(cookie);
    if (!name || name === ACCESS_TOKEN_COOKIE || name === LEGACY_USER_COOKIE) {
      continue;
    }
    response.headers.append("set-cookie", cookie);
  }
  return response;
}

function getSetCookieName(setCookie: string): string | null {
  const head = setCookie.split(";")[0] ?? "";
  const eq = head.indexOf("=");
  if (eq <= 0) return null;
  return head.slice(0, eq).trim() || null;
}

function getSetCookieHeaders(headers: Headers): string[] {
  const withGetSetCookie = headers as Headers & {
    getSetCookie?: () => string[];
  };
  const values = withGetSetCookie.getSetCookie?.() ?? [];
  if (values.length > 0) return values;
  const single = headers.get("set-cookie");
  return single ? [single] : [];
}

function mergeCookieHeader(existing: string, setCookies: string[]): string {
  const map = new Map<string, string>();

  for (const pair of existing.split(/;\s*/)) {
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (name) map.set(name, value);
  }

  for (const setCookie of setCookies) {
    const head = setCookie.split(";")[0] ?? "";
    const eq = head.indexOf("=");
    if (eq <= 0) continue;
    const name = head.slice(0, eq).trim();
    const value = head.slice(eq + 1).trim();
    if (!name) continue;
    if (value === "") map.delete(name);
    else map.set(name, value);
  }

  return [...map.entries()]
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

/**
 * Forward the refreshed access token to downstream route handlers and server
 * components by rewriting the ``Cookie`` header on the request that Next.js
 * passes through.
 *
 * Set-Cookie on the response only updates the browser's cookie jar for the
 * *next* request. Without this step, the current request's downstream
 * handlers still read ``cookies()`` from the original (expired) cookie
 * header — producing spurious 401s / login redirects the moment the reactive
 * refresh path fires (user idle past access-token TTL).
 *
 * The legacy user_token cookie is stripped in the forwarded header to match
 * the Set-Cookie deletion emitted by ``setTokenCookies``.
 */
function forwardRefreshedRequest(
  req: NextRequest,
  newAccessToken: string,
  extraHeaders?: Record<string, string>,
  setCookies: string[] = [],
): NextResponse {
  const baseCookie = req.cookies
    .getAll()
    .filter(
      (c) => c.name !== ACCESS_TOKEN_COOKIE && c.name !== LEGACY_USER_COOKIE,
    )
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
  const renewedCookie = mergeCookieHeader(baseCookie, setCookies);
  const forwardedCookie = mergeCookieHeader(renewedCookie, [
    `${ACCESS_TOKEN_COOKIE}=${newAccessToken}; Path=/`,
  ]);

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("cookie", forwardedCookie);
  for (const [key, value] of Object.entries(extraHeaders ?? {})) {
    requestHeaders.set(key, value);
  }
  return NextResponse.next({ request: { headers: requestHeaders } });
}

function forwardRefreshedAdminPageRequest(
  req: NextRequest,
  newAccessToken: string,
  setCookies: string[] = [],
): NextResponse {
  return forwardRefreshedRequest(
    req,
    newAccessToken,
    {
      "x-pathname": req.nextUrl.pathname,
    },
    setCookies,
  );
}

const REFRESH_FORWARD_HEADERS = [
  "cf-connecting-ip",
  "fly-client-ip",
  "true-client-ip",
  "user-agent",
  "x-forwarded-for",
  "x-real-ip",
  "x-vercel-forwarded-for",
] as const;

function buildRefreshHeaders(
  req: NextRequest,
  cookieHeader: string,
): Record<string, string> {
  const headers: Record<string, string> = {
    cookie: cookieHeader,
    accept: "application/json",
  };
  for (const name of REFRESH_FORWARD_HEADERS) {
    const value = req.headers.get(name);
    if (value) headers[name] = value;
  }
  return headers;
}

/**
 * Base URL for the same-container fetch to /api/auth/refresh.
 *
 * The naive default — `req.nextUrl.origin` — points at the *external*
 * hostname (e.g. https://mythorneai.com). In Docker Swarm / Dockploy /
 * any K8s setup, a pod calling its own public URL must hairpin through
 * the load balancer back to itself; many ingress configurations refuse
 * that loop and fetch fails with `fetch failed` (undici connect error).
 *
 * The Edge-runtime middleware runs in the *same* Node process that
 * serves /api/auth/refresh, so the route is always reachable on the
 * loopback interface at the container's listening port. `INTERNAL_SELF_URL`
 * lets ops override the default per environment (e.g. point at a service
 * DNS name when the edge layer is split off the Node container).
 */
const INTERNAL_REFRESH_BASE_URL =
  process.env.INTERNAL_SELF_URL ?? "http://127.0.0.1:3000";

/**
 * Refresh by delegating to apps/web's own /api/auth/refresh route handler.
 *
 * The route handler runs in the Node runtime and uses a Redis SETNX lock
 * keyed on the better-auth session cookie to ensure only ONE pod fires the
 * upstream get-session+token pair per session per ~5 seconds. Concurrent
 * callers (whether on the same pod or different pods) wait briefly for the
 * leader's refresh to land, then mint a JWT against the renewed session.
 *
 * Returns the new access token + its TTL. ``null`` on:
 *   - 401 (session expired upstream)
 *   - 503 (refresh-in-progress timed out — caller should retry)
 *   - network failure / timeout
 *
 * The middleware path can't import ioredis (Edge runtime), which is why the
 * lock has to live in the Node-side route. The localhost hop adds a few ms
 * but the cluster-safety win is worth it.
 */
async function doRefresh(
  req: NextRequest,
  cookieHeader: string,
): Promise<RefreshResult | null> {
  const refreshUrl = new URL("/api/auth/refresh", INTERNAL_REFRESH_BASE_URL);

  try {
    const res = await fetch(refreshUrl, {
      method: "POST",
      headers: buildRefreshHeaders(req, cookieHeader),
      // The route handler bounds the leader at 10s and the held-lock waiters
      // at ~1.5s. Cap at 6s so middleware never hangs longer than that.
      signal: AbortSignal.timeout(6_000),
    });

    if (!res.ok) {
      return null;
    }

    const body = (await res.json()) as {
      ok?: boolean;
      accessToken?: string;
      expiresIn?: number;
    };

    if (
      body.ok !== true ||
      typeof body.accessToken !== "string" ||
      typeof body.expiresIn !== "number"
    ) {
      edgeLog("warn", "doRefresh: unexpected response shape", {
        op: "doRefresh",
        hasAccessToken: typeof body.accessToken === "string",
        hasExpiresIn: typeof body.expiresIn === "number",
        ok: body.ok,
      });
      return null;
    }

    return {
      accessToken: body.accessToken,
      expiresIn: body.expiresIn,
      setCookies: getSetCookieHeaders(res.headers),
    };
  } catch (err) {
    edgeLog("error", "doRefresh error", {
      op: "doRefresh",
      err: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

/**
 * Tag the active Sentry scope with the authenticated user. When the token is
 * absent/invalid, clear the user so previously-set identity from another
 * request (in the same edge isolate) doesn't bleed into the new request's
 * scope. ip_address: "{{auto}}" lets Sentry fill in the client IP server-side.
 */
function applySentryUser(tokenStatus: TokenStatus): void {
  if (tokenStatus.status === "valid") {
    Sentry.setUser({
      id: tokenStatus.sub,
      email: tokenStatus.email,
      ip_address: "{{auto}}",
      organization: tokenStatus.organizationId,
    });
  } else {
    Sentry.setUser(null);
  }
}

function withPathname(req: NextRequest): NextResponse {
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pathname", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

// ── Edge-runtime structured logging ─────────────────────────────────
//
// Middleware runs in the Edge runtime, which forbids node:* imports —
// so we can't pull in `@thorneai/logger` (which transitively imports
// `pino`'s thread-stream + Node fs). Instead, emit one-line JSON via
// `console.log` so log aggregators (Vercel, Axiom, Datadog) parse the
// payload as structured data even though the underlying call is the
// minimal `console` polyfill that the Edge runtime ships.
type LogLevel = "info" | "warn" | "error";

function edgeLog(
  level: LogLevel,
  message: string,
  context?: Record<string, unknown>,
): void {
  const payload = {
    level,
    msg: message,
    component: "middleware",
    time: new Date().toISOString(),
    ...context,
  };
  // The Edge runtime's console.* writes to stderr/stdout in JSON-friendly
  // form already; using a single line keeps log shippers happy.
  if (level === "error") console.error(JSON.stringify(payload));
  else if (level === "warn") console.warn(JSON.stringify(payload));
  else console.log(JSON.stringify(payload));
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Reset Sentry scope at the very top of every request. Edge isolates
  // are reused across requests, so a Sentry.setUser({...}) from a prior
  // protected request would otherwise bleed into events captured during
  // a subsequent public-route / webhook request. Clearing here, before
  // any branch returns or any await runs, guarantees deterministic
  // identity for whatever follows: protected branches re-set the user
  // via applySentryUser; non-auth branches stay anonymous.
  Sentry.setUser(null);

  // Public API paths — always allow
  if (matchPrefix(pathname, PUBLIC_API_PATHS)) {
    return NextResponse.next();
  }

  // ── Auth pages: redirect-if-authed ─────────────────────────────
  //
  // Visitors who already have a valid (or refreshable) session shouldn't see
  // the signin/signup forms — bounce them to the dashboard. Mirrors the
  // existing page-level `redirect("/dashboard")` guard in each page.tsx,
  // but adds the refresh path so an *expired* access_token doesn't strand
  // the user on signin when the better-auth session is still alive.
  if (matchExact(pathname, AUTH_REDIRECT_IF_AUTHED_PATHS)) {
    const tokenStatus = await checkUserToken(req);
    const callback = safeCallbackUrl(req);
    const cookieHeader = req.headers.get("cookie") ?? "";
    const hasSession = hasBetterAuthSessionCookie(req);

    // Admins don't carry org memberships and would trip
    // ORGANIZATION_NOT_SELECTED on the user dashboard — route them to
    // /admin/dashboard instead. Honour an explicit ``callbackUrl`` either
    // way (it's already validated same-origin by safeCallbackUrl).
    const destFor = (isAdmin: boolean): string =>
      callback ?? (isAdmin ? "/admin/dashboard" : "/dashboard");

    // Valid token → redirect. Refresh opportunistically if expiring soon.
    if (tokenStatus.status === "valid") {
      const dest = destFor(tokenStatus.isAdmin);
      if (tokenStatus.expiringSoon && hasSession) {
        const newTokens = await doRefresh(req, cookieHeader);
        if (newTokens) {
          return setTokenCookies(
            NextResponse.redirect(new URL(dest, req.url)),
            newTokens,
          );
        }
      }
      return NextResponse.redirect(new URL(dest, req.url));
    }

    // Expired or missing access_token + live better-auth session → refresh,
    // then redirect with the freshly-minted Set-Cookie attached. Skip for
    // "invalid" (forged/tampered) — never reward those with a /token mint.
    //
    // Re-verify the freshly-minted JWT to read the `isAdmin` claim safely;
    // using `decodeJwt` here would let an attacker who controls the refresh
    // response inject `isAdmin: true` and steer the redirect.
    if (tokenStatus.status !== "invalid" && hasSession) {
      const newTokens = await doRefresh(req, cookieHeader);
      if (newTokens) {
        let isAdmin = false;
        try {
          const refreshJwks = getUserJWKS();
          if (refreshJwks) {
            const { payload: claims } = await jwtVerify(
              newTokens.accessToken,
              refreshJwks,
              {
                audience: getJwtAudience(),
                issuer: getJwtIssuer(),
                algorithms: ["RS256"],
              },
            );
            isAdmin = claims.isAdmin === true;
          }
        } catch (verifyErr) {
          // Freshly-minted JWT failed verification (JWKS rotation mid-flight,
          // etc.). Fall back to user dashboard rather than admin — a verified
          // user is the conservative default.
          edgeLog("warn", "redirect-if-authed: post-refresh jwtVerify failed", {
            op: "auth-redirect-refresh-verify",
            err: verifyErr instanceof Error ? verifyErr.message : String(verifyErr),
          });
        }
        return setTokenCookies(
          NextResponse.redirect(new URL(destFor(isAdmin), req.url)),
          newTokens,
        );
      }
    }

    // No path to authenticated state — render the signin/signup page.
    return NextResponse.next();
  }

  // ── Admin auth pages: redirect-if-authed (admin tokens only) ───
  //
  // Mirrors the user branch above but the bounce happens only when the
  // token is an admin token. A signed-in *non-admin* user gets the form
  // rendered so they can log in with separate admin credentials. The
  // refresh path is gated the same way: refreshed token's `isAdmin`
  // claim is re-verified via jwtVerify (not decodeJwt) so an attacker
  // who controls the refresh response can't inject `isAdmin: true`.
  if (matchExact(pathname, ADMIN_AUTH_REDIRECT_IF_AUTHED_PATHS)) {
    const tokenStatus = await checkUserToken(req);
    const callback = safeCallbackUrl(req);
    const dest = callback ?? "/admin/dashboard";
    const cookieHeader = req.headers.get("cookie") ?? "";
    const hasSession = hasBetterAuthSessionCookie(req);

    // Valid admin token → redirect. Refresh opportunistically if expiring.
    if (tokenStatus.status === "valid" && tokenStatus.isAdmin) {
      if (tokenStatus.expiringSoon && hasSession) {
        const newTokens = await doRefresh(req, cookieHeader);
        if (newTokens) {
          return setTokenCookies(
            NextResponse.redirect(new URL(dest, req.url)),
            newTokens,
          );
        }
      }
      return NextResponse.redirect(new URL(dest, req.url));
    }

    // Expired or missing access_token + live better-auth session → refresh,
    // then redirect only when the freshly-minted JWT carries isAdmin=true.
    // For a refreshed non-admin token, install the cookies (so user routes
    // keep working) but render the admin form below.
    if (
      (tokenStatus.status === "expired" || tokenStatus.status === "missing") &&
      hasSession
    ) {
      const newTokens = await doRefresh(req, cookieHeader);
      if (newTokens) {
        let newIsAdmin = false;
        try {
          const refreshJwks = getUserJWKS();
          if (refreshJwks) {
            const { payload: claims } = await jwtVerify(
              newTokens.accessToken,
              refreshJwks,
              {
                audience: getJwtAudience(),
                issuer: getJwtIssuer(),
                algorithms: ["RS256"],
              },
            );
            newIsAdmin = claims.isAdmin === true;
          }
        } catch (verifyErr) {
          edgeLog(
            "warn",
            "admin-redirect-if-authed: post-refresh jwtVerify failed",
            {
              op: "admin-auth-redirect-refresh-verify",
              err:
                verifyErr instanceof Error
                  ? verifyErr.message
                  : String(verifyErr),
            },
          );
        }
        if (newIsAdmin) {
          return setTokenCookies(
            NextResponse.redirect(new URL(dest, req.url)),
            newTokens,
          );
        }
        // Refreshed but not admin — keep the renewed cookies and render
        // the form so they can authenticate with admin credentials.
        return setTokenCookies(withPathname(req), newTokens);
      }
    }

    // Valid non-admin / invalid / no session — render the form. withPathname
    // mirrors the rest of the admin branch so server components downstream
    // can read x-pathname.
    return withPathname(req);
  }

  const needsUser = matchPrefix(pathname, USER_PROTECTED_PATHS);
  const isAdminPage = pathname.startsWith("/admin");
  const isAdminApi = pathname.startsWith("/api/admin");
  const adminPageIsPublic =
    matchExact(pathname, ADMIN_PUBLIC_EXACT_PATHS) ||
    matchPrefix(pathname, ADMIN_PUBLIC_PREFIX_PATHS);
  const adminPageNeedsAuth = isAdminPage && !adminPageIsPublic;
  const adminApiNeedsAuth =
    isAdminApi && !matchExact(pathname, ADMIN_API_PUBLIC_PATHS);

  if (!needsUser && !adminPageNeedsAuth && !adminApiNeedsAuth) {
    return isAdminPage ? withPathname(req) : NextResponse.next();
  }

  // ── User routes ──────────────────────────────────────────
  if (needsUser) {
    const tokenStatus = await checkUserToken(req);
    applySentryUser(tokenStatus);

    // 1. Token valid, not expiring soon → fast path
    if (tokenStatus.status === "valid" && !tokenStatus.expiringSoon) {
      return clearLegacyCookies(NextResponse.next());
    }

    // Refresh is driven by the better-auth session cookie. We forward the
    // entire request cookie header to apps/web's own refresh route, which
    // in turn talks to apps/auth and dedups across pods via Redis. Skip
    // the localhost hop when no session cookie is present — the refresh
    // route would just 401, and the cost of detecting that locally is one
    // cookie scan vs a full HTTP round-trip.
    const hasSession = hasBetterAuthSessionCookie(req);
    const cookieHeader = req.headers.get("cookie") ?? "";

    // 2. Token valid but expiring soon → proactive refresh
    //    Let the request through immediately (token is still valid), and
    //    piggyback refreshed tokens on the response via Set-Cookie. Also
    //    forward the new token on the request so downstream handlers see
    //    the fresh value rather than one 30s from the expiry cliff.
    if (tokenStatus.status === "valid" && tokenStatus.expiringSoon) {
      if (hasSession) {
        const newTokens = await doRefresh(req, cookieHeader);
        if (newTokens) {
          return setTokenCookies(
            forwardRefreshedRequest(
              req,
              newTokens.accessToken,
              undefined,
              newTokens.setCookies,
            ),
            newTokens,
          );
        }
      }
      // Refresh failed (or no session cookie) but token is still valid —
      // let the request through. The next request will try again.
      return clearLegacyCookies(NextResponse.next());
    }

    // 3. Token expired or missing — reactive refresh (last resort)
    //    Forward the new token on the request; otherwise downstream route
    //    handlers / server components read cookies() from the original
    //    (expired) request and return 401 / redirect to login despite the
    //    refresh succeeding.
    //
    //    Skip refresh for "invalid" tokens (wrong signature / tampered) —
    //    don't reward forged tokens with a round-trip to the refresh endpoint.
    if (tokenStatus.status !== "invalid" && hasSession) {
      const newTokens = await doRefresh(req, cookieHeader);
      if (newTokens) {
        return setTokenCookies(
          forwardRefreshedRequest(
            req,
            newTokens.accessToken,
            undefined,
            newTokens.setCookies,
          ),
          newTokens,
        );
      }
    }

    // No valid token, no refresh possible — redirect or 401.
    // Admin paths get redirected to /admin/login rather than /auth/signin
    // so an unauth'd admin landing on a protected admin page doesn't bounce
    // through the user-facing signin page. (`USER_PROTECTED_PATHS` and
    // `/admin/*` don't currently overlap, but isAdminPage is a tiny
    // defensive guard against future overlap and matches the redirect
    // target used by the dedicated admin branch below.)
    if (isApiPath(pathname)) {
      return clearAllUserCookies(
        NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
      );
    }

    const signinPath = isAdminPage ? "/admin/login" : "/auth/signin";
    return clearAllUserCookies(redirectWithReason(req, signinPath));
  }

  // ── Admin routes ─────────────────────────────────────────
  //
  // Admin authentication rides exclusively on the unified RS256
  // `access_token` minted by better-auth, distinguished from ordinary
  // user tokens by an `isAdmin: true` custom claim. The decision matrix
  // mirrors the user-routes branch with one extra check (isAdmin).
  if (adminPageNeedsAuth || adminApiNeedsAuth) {
    const tokenStatus = await checkUserToken(req);
    applySentryUser(tokenStatus);

    // 1. Token valid + isAdmin=true → coarse role gate, then allow (fast path)
    if (
      tokenStatus.status === "valid" &&
      tokenStatus.isAdmin &&
      !tokenStatus.expiringSoon
    ) {
      if (
        isAdminPage &&
        !isAdminRoleAllowedForPath(
          pathname,
          tokenStatus.adminRole,
          tokenStatus.adminRoleClaimPresent,
        )
      ) {
        return NextResponse.redirect(new URL("/admin/dashboard", req.url));
      }
      return isAdminPage ? withPathname(req) : NextResponse.next();
    }

    // 2. Token valid + isAdmin=false → reject without further fallback.
    //    Returning here prevents a non-admin user from racing /admin/login
    //    after a refresh window opened. Done before the refresh path so
    //    we don't waste a /token mint on a session that could never be
    //    elevated to admin.
    if (tokenStatus.status === "valid" && !tokenStatus.isAdmin) {
      return isApiPath(pathname)
        ? NextResponse.json({ error: "Forbidden" }, { status: 403 })
        : redirectWithReason(req, "/admin/login", "not_admin");
    }

    const hasSession = hasBetterAuthSessionCookie(req);
    const cookieHeader = req.headers.get("cookie") ?? "";

    // 3. Token valid + isAdmin=true + expiring soon → proactive refresh.
    //    Same shape as user-routes branch: pass through with new tokens
    //    piggybacked on Set-Cookie + forwarded into the downstream request.
    //    The coarse role gate runs against the still-valid token's role; a
    //    refresh can't elevate access on its own.
    if (
      tokenStatus.status === "valid" &&
      tokenStatus.isAdmin &&
      tokenStatus.expiringSoon
    ) {
      if (
        isAdminPage &&
        !isAdminRoleAllowedForPath(
          pathname,
          tokenStatus.adminRole,
          tokenStatus.adminRoleClaimPresent,
        )
      ) {
        return NextResponse.redirect(new URL("/admin/dashboard", req.url));
      }
      if (hasSession) {
        const newTokens = await doRefresh(req, cookieHeader);
        if (newTokens) {
          const passThrough = isAdminPage
            ? withPathname(req)
            : forwardRefreshedRequest(
                req,
                newTokens.accessToken,
                undefined,
                newTokens.setCookies,
              );
          return setTokenCookies(passThrough, newTokens);
        }
      }
      // Refresh failed (or no session cookie) but token still valid —
      // pass through; next request retries.
      return isAdminPage ? withPathname(req) : NextResponse.next();
    }

    // 4. Token expired or missing → reactive refresh.
    //    If refresh succeeds AND the new token has isAdmin=true, allow.
    //    Otherwise fall through to the unauthorized branch.
    //    Skip for "invalid" tokens (forged/tampered) — no refresh attempt.
    if (tokenStatus.status !== "invalid" && hasSession) {
      const newTokens = await doRefresh(req, cookieHeader);
      if (newTokens) {
        // Re-check isAdmin on the freshly-minted JWT — better-auth could
        // have demoted the user since the last token (admin-revoke flow).
        // IMPORTANT: use jwtVerify (not decodeJwt) so an attacker who
        // controls the refresh response can't inject arbitrary claims.
        try {
          const refreshJwks = getUserJWKS();
          if (!refreshJwks) throw new Error("JWKS unavailable");
          const { payload: claims } = await jwtVerify(
            newTokens.accessToken,
            refreshJwks,
            {
              audience: getJwtAudience(),
              issuer: getJwtIssuer(),
              algorithms: ["RS256"],
            },
          );
          if (claims.isAdmin === true) {
            // Apply the coarse role gate against the freshly-minted role
            // claim too — a refresh that lands on a restricted page must
            // not bypass the same check the fast path enforces.
            if (
              isAdminPage &&
              !isAdminRoleAllowedForPath(
                pathname,
                parseAdminRole(claims.adminRole),
                typeof claims.adminRole === "string",
              )
            ) {
              return setTokenCookies(
                NextResponse.redirect(new URL("/admin/dashboard", req.url)),
                newTokens,
              );
            }
            const passThrough = isAdminPage
              ? forwardRefreshedAdminPageRequest(
                  req,
                  newTokens.accessToken,
                  newTokens.setCookies,
                )
              : forwardRefreshedRequest(
                  req,
                  newTokens.accessToken,
                  undefined,
                  newTokens.setCookies,
                );
            return setTokenCookies(passThrough, newTokens);
          }
          // Refreshed but not admin anymore — set the new cookie (so user
          // routes still work) then redirect/403 from /admin.
          const rejection = isApiPath(pathname)
            ? NextResponse.json({ error: "Forbidden" }, { status: 403 })
            : redirectWithReason(req, "/admin/login", "not_admin");
          return setTokenCookies(rejection, newTokens);
        } catch (refreshVerifyErr) {
          // Freshly-minted JWT failed verification (JWKS rotation mid-flight,
          // issuer mismatch, etc.). Log so operators see the signal; fall
          // through to the unauthorized branch.
          console.warn(
            "[middleware] post-refresh jwtVerify failed:",
            refreshVerifyErr instanceof Error
              ? refreshVerifyErr.message
              : refreshVerifyErr,
          );
        }
      }
    }

    // 5. No valid token, no refresh possible — redirect or 401.
    if (isApiPath(pathname)) {
      return clearAllUserCookies(
        NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
      );
    }
    return clearAllUserCookies(redirectWithReason(req, "/admin/login"));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/cv/:path*",
    "/speech/:path*",
    "/simulations/:path*",
    "/interview/:path*",
    "/usage/:path*",
    "/portfolio/:path*",
    "/class/:path*",
    "/notifications/:path*",
    "/curriculum/:path*",
    "/account/:path*",
    "/api/credits/:path*",
    "/api/simulations/:path*",
    "/api/interview/:path*",
    "/api/speech/:path*",
    "/api/cv/:path*",
    "/api/curriculum/:path*",
    "/api/usage/:path*",
    "/api/portfolio/:path*",
    "/api/class/:path*",
    "/api/notifications/:path*",
    "/admin/:path*",
    "/api/admin/:path*",
    "/auth/signin",
    "/auth/signup",
  ],
};
