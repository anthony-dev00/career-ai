import { NextResponse } from "next/server";

import {
  fetchJwtFromSession,
  forwardSetCookies,
  getAuthAppUrl,
  setAccessTokenCookie,
} from "@/lib/auth/better-auth-proxy";
import { clearUserAuthCookies } from "@/lib/auth/cookies";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { createRateLimiter, getClientIp } from "@/lib/auth/rate-limit";
import { logSsoAuditEvent } from "@/lib/auth/audit-log";
import { emitAuditEvent } from "@/lib/audit/log";
import { logger } from "@/lib/logger";
import {
  acquireRefreshLock,
  releaseRefreshLock,
} from "@/lib/auth/refresh-lock";

// better-auth has no /api/auth/refresh endpoint — sessions auto-renew via
// /api/auth/get-session. This route preserves the `{ ok: true }` response
// contract for the UI while internally:
//   1. Forwarding the request cookies to /api/auth/get-session (auto-renews
//      the better-auth session cookie if eligible).
//   2. Folding any renewed Set-Cookie values into the cookie jar before
//      calling /api/auth/token to mint a fresh RS256 JWT.
//   3. Setting the JWT as the apps/web `access_token` cookie that the edge
//      middleware reads.
//
// The Edge middleware also delegates to this route for its proactive /
// reactive refresh paths so the cluster-safe Redis lock here dedups
// concurrent refreshes across pods. The middleware would otherwise hit
// apps/auth directly — but ioredis can't load in the Edge runtime, so the
// lock has to live here in the Node-side route.
//
// Response shape:
//   200  { ok: true, accessToken, expiresIn, sessionRenewed }
//   401  { error: "Session expired" }
//   429  { error: "Too many requests..." }
//   503  { error: "Refresh in progress" } — held-lock waiter timed out
//
// `accessToken` is included in the JSON body so the edge middleware can
// forward it onto the request cookie header for the same hop. Browser
// callers can ignore the body and rely on the Set-Cookie headers as before.

const limiter = createRateLimiter("auth/refresh", {
  maxTokens: 10,
  windowMs: 60_000,
});

const ACCESS_TOKEN_TTL_SEC = 1800; // matches setAccessTokenCookie's Max-Age

/**
 * Held-lock retry: the leader pod's refresh round-trip is bounded by the
 * lock TTL (5s). We wait up to ~1.5s for it to land before giving up, which
 * keeps the request well under typical client timeouts.
 */
const HELD_LOCK_RETRY_DELAY_MS = 150;
const HELD_LOCK_MAX_RETRIES = 9; // 150ms * 10 attempts ≈ 1.5s total wait
const HELD_LOCK_INITIAL_DELAY_MS = 150;

/**
 * Exact better-auth session cookie names. The default cookie is
 * `better-auth.session_token`; with `useSecureCookies=true` better-auth
 * prepends the `__Secure-` browser prefix. Match on this exact pair rather
 * than a suffix — a third-party cookie named e.g. `acme.session_token`
 * would otherwise be mistakenly used as the refresh-lock key, causing
 * cross-tenant lock collisions.
 *
 * Mirrors the explicit allowlist in apps/web/src/middleware.ts.
 */
const BETTER_AUTH_SESSION_COOKIE_NAMES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
] as const;

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent") ?? "";

  try {
    const rl = await limiter.check(ip);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)),
          },
        },
      );
    }

    const cookieHeader = request.headers.get("cookie") ?? "";
    if (!cookieHeader) {
      return NextResponse.json({ error: "No session" }, { status: 401 });
    }

    // Extract better-auth's opaque session token to use as the lock key.
    // Falls back to the entire cookie header when the session cookie isn't
    // present — that path won't refresh anything anyway, but using the raw
    // header keeps the semantic ("one refresh per cookie set per second")
    // correct.
    const sessionToken =
      readBetterAuthSessionToken(cookieHeader) ?? cookieHeader;

    const lock = await acquireRefreshLock(sessionToken);

    if (lock.state === "held") {
      return await waitForLeaderRefresh({
        cookieHeader,
        ip,
        userAgent,
      });
    }

    try {
      return await performRefresh({ cookieHeader, ip, userAgent });
    } finally {
      if (lock.state === "acquired") {
        // CAS-delete keyed on the per-acquire token so a successor pod's
        // lock isn't yanked if our refresh ran past the TTL.
        await releaseRefreshLock(sessionToken, lock.token);
      }
    }
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to refresh session.",
      logTag: "[auth/refresh]",
    });
  }
}

/**
 * Leader path: hit apps/auth's get-session + /token, mint a fresh JWT, and
 * return it in the response body + as a Set-Cookie. Either ``"acquired"`` or
 * ``"skipped"`` (no Redis configured) callers run this path.
 */
async function performRefresh(opts: {
  cookieHeader: string;
  ip: string;
  userAgent: string;
}): Promise<NextResponse> {
  const { cookieHeader, ip, userAgent } = opts;
  const authUrl = getAuthAppUrl();

  // Step 1 — refresh / validate the better-auth session.
  const sessionRes = await fetch(`${authUrl}/api/auth/get-session`, {
    method: "GET",
    headers: { cookie: cookieHeader, accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!sessionRes.ok) {
    void logSsoAuditEvent({
      action: "auth.refresh.failure",
      result: "failure",
      ipAddress: ip,
      userAgent,
      metadata: { stage: "get-session", status: sessionRes.status },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit-log] auth.refresh.failure failed",
      ),
    );
    await clearUserAuthCookies();
    return NextResponse.json({ error: "Session expired" }, { status: 401 });
  }

  // Fold renewed session cookies into the cookie jar before /token.
  const renewedSetCookies =
    (sessionRes.headers as Headers & { getSetCookie?: () => string[] })
      .getSetCookie?.() ?? [];
  const renewedCookieHeader = mergeCookieHeader(
    cookieHeader,
    renewedSetCookies,
  );

  // Capture the session's userId for the audit emission below; harmless if
  // the body is malformed — we still proceed with the refresh.
  let sessionUserId: string | null = null;
  let sessionOrgId: string | null = null;
  try {
    const body = (await sessionRes.clone().json()) as
      | {
          user?: { id?: string };
          session?: { activeOrganizationId?: string | null };
        }
      | null;
    sessionUserId = body?.user?.id ?? null;
    sessionOrgId = body?.session?.activeOrganizationId ?? null;
  } catch {
    /* non-JSON response or no body — skip */
  }

  // Step 2 — mint a fresh RS256 JWT.
  const jwt = await fetchJwtFromSession(renewedCookieHeader);
  if (!jwt) {
    void logSsoAuditEvent({
      action: "auth.refresh.failure",
      result: "failure",
      ipAddress: ip,
      userAgent,
      metadata: { stage: "mint-jwt" },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit-log] auth.refresh.failure failed",
      ),
    );
    await clearUserAuthCookies();
    return NextResponse.json({ error: "Session expired" }, { status: 401 });
  }

  void logSsoAuditEvent({
    action: "auth.refresh.success",
    result: "success",
    ipAddress: ip,
    userAgent,
  }).catch((err) =>
    logger.error(
      { error: String(err) },
      "[audit-log] auth.refresh.success failed",
    ),
  );

  // Emit the human-readable audit row for refresh-token rotation. Distinct
  // from the legacy `auth.refresh.success` action above (which lives on the
  // unstructured AuditEventLog table); this one targets OrganizationAuditLog
  // and renders in the org/admin audit UI.
  if (sessionUserId) {
    void emitAuditEvent({
      event: "REFRESH_TOKEN_ROTATED",
      organizationId: sessionOrgId,
      actorId: sessionUserId,
      targetUserId: sessionUserId,
      ipAddress: ip,
      userAgent,
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] REFRESH_TOKEN_ROTATED emit failed",
      ),
    );
  }

  const res = NextResponse.json({
    ok: true,
    accessToken: jwt,
    expiresIn: ACCESS_TOKEN_TTL_SEC,
    sessionRenewed: renewedSetCookies.length > 0,
  });
  // Forward better-auth's renewed session Set-Cookie headers so the
  // browser's session cookie tracks the auto-renewed value.
  forwardSetCookies(sessionRes, res);
  setAccessTokenCookie(res, jwt);
  return res;
}

/**
 * Held-lock path: another pod (or another in-process caller) is mid-refresh.
 * Briefly wait, then re-read the session to mint a JWT off the renewed
 * cookies. We never fire our own get-session/token round-trip — the leader
 * does that, and we just piggyback off the result by hitting /token alone
 * once the session is renewed.
 *
 * Note: we don't share the leader's response across requests via Redis (no
 * pubsub fan-out for one-second windows). Instead we trust that by the time
 * the leader's lock releases, better-auth's session cookie is renewed, and
 * a fresh /token call against the *original* cookie header will succeed.
 * The leader minted its JWT against *renewed* cookies; ours is minted
 * against the original cookies but the underlying session has been rotated
 * upstream so the new JWT has a fresh `iat`/`exp` regardless.
 */
async function waitForLeaderRefresh(opts: {
  cookieHeader: string;
  ip: string;
  userAgent: string;
}): Promise<NextResponse> {
  const { cookieHeader, ip, userAgent } = opts;

  await sleep(HELD_LOCK_INITIAL_DELAY_MS);

  for (let attempt = 0; attempt < HELD_LOCK_MAX_RETRIES; attempt++) {
    const jwt = await fetchJwtFromSession(cookieHeader);
    if (jwt) {
      void logSsoAuditEvent({
        action: "auth.refresh.success",
        result: "success",
        ipAddress: ip,
        userAgent,
        metadata: { followedLeader: true },
      }).catch((err) =>
        logger.error(
          { error: String(err) },
          "[audit-log] auth.refresh.success failed",
        ),
      );

      const res = NextResponse.json({
        ok: true,
        accessToken: jwt,
        expiresIn: ACCESS_TOKEN_TTL_SEC,
        sessionRenewed: false,
      });
      setAccessTokenCookie(res, jwt);
      return res;
    }

    await sleep(HELD_LOCK_RETRY_DELAY_MS);
  }

  // Leader didn't land in time. Tell the caller to retry — never hang.
  return NextResponse.json(
    { error: "Refresh in progress" },
    { status: 503, headers: { "Retry-After": "1" } },
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Find the better-auth session cookie value on a raw Cookie header. The
 * default name is ``better-auth.session_token`` but with secure cookies it
 * becomes ``__Secure-better-auth.session_token``. Match the EXACT name pair
 * — a third-party cookie like `acme.session_token` should never be picked
 * up as the refresh-lock key.
 */
function readBetterAuthSessionToken(cookieHeader: string): string | null {
  for (const pair of cookieHeader.split(/;\s*/)) {
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (
      value &&
      (BETTER_AUTH_SESSION_COOKIE_NAMES as readonly string[]).includes(name)
    ) {
      return value;
    }
  }
  return null;
}

/**
 * Merge upstream Set-Cookie headers into the existing request `Cookie`
 * header so a follow-up request sees the renewed values. Upstream wins on
 * collision; an empty value clears the cookie locally.
 *
 * Mirrors the helper in middleware.ts but kept inline because middleware
 * runs in the Edge runtime and can't share Node-specific imports.
 */
function mergeCookieHeader(existing: string, setCookies: string[]): string {
  const map = new Map<string, string>();

  for (const pair of existing.split(/;\s*/)) {
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    if (name) map.set(name, pair.slice(eq + 1).trim());
  }

  for (const setCookie of setCookies) {
    const head = setCookie.split(";")[0] ?? "";
    const eq = head.indexOf("=");
    if (eq <= 0) continue;
    const name = head.slice(0, eq).trim();
    const value = head.slice(eq + 1).trim();
    if (!name) continue;
    if (value === "") {
      map.delete(name);
    } else {
      map.set(name, value);
    }
  }

  return [...map.entries()].map(([n, v]) => `${n}=${v}`).join("; ");
}
