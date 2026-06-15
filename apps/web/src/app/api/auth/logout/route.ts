import { NextResponse } from "next/server";

import { clearAuthCookies } from "@/lib/auth";
import {
  buildBetterAuthProxyHeaders,
  forwardSetCookies,
  getAuthAppUrl,
} from "@/lib/auth/better-auth-proxy";
import { clearUserAuthCookies } from "@/lib/auth/cookies";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { logSsoAuditEvent } from "@/lib/auth/audit-log";
import { getClientIp } from "@/lib/auth/rate-limit";
import { logger } from "@/lib/logger";

// Thin proxy to better-auth's /api/auth/sign-out. Forwards the caller's
// cookies so better-auth can identify and revoke the session. We then clear
// apps/web-side cookies (`access_token`, legacy `refresh_token`,
// `user_token`, `admin_token`) regardless of upstream result — "log out
// always succeeds for the user" is the UX contract.

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent") ?? "";

  try {
    const cookieHeader = request.headers.get("cookie") ?? "";

    let upstream: Response | null = null;
    try {
      // No body on this POST — omit content-type. Fastify on apps/auth
      // runs the JSON parser when CT is `application/json`, and an empty
      // body trips FST_ERR_CTP_EMPTY_JSON_BODY (400) before better-auth
      // gets to revoke the session.
      upstream = await fetch(`${getAuthAppUrl()}/api/auth/sign-out`, {
        method: "POST",
        headers: buildBetterAuthProxyHeaders(request, {
          cookie: cookieHeader,
          "user-agent": userAgent,
        }),
        signal: AbortSignal.timeout(5000),
      });
    } catch (err) {
      // SLO is best-effort — swallow and continue clearing cookies.
      logger.warn(
        { err },
        "[auth/logout] sign-out upstream failed (non-fatal)",
      );
    }

    // Always clear cookies — even if SLO failed.
    await clearUserAuthCookies();
    await clearAuthCookies("admin"); // Keep clearing admin cookie too.

    void logSsoAuditEvent({
      action: "auth.logout",
      result: "success",
      ipAddress: ip,
      userAgent,
    }).catch((err) =>
      logger.error({ error: String(err) }, "[audit-log] auth.logout failed"),
    );

    const res = NextResponse.json({ ok: true });
    // Forward better-auth's cookie-clearing Set-Cookie headers so the
    // browser's session cookie is also cleared.
    if (upstream) forwardSetCookies(upstream, res);
    return res;
  } catch (error) {
    // Even on unexpected errors, clear cookies before returning.
    try {
      await clearUserAuthCookies();
    } catch {
      // Cookie clearing is last resort — swallow.
    }
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to sign out.",
      logTag: "[auth/logout]",
    });
  }
}
