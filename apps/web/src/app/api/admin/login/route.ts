import { NextResponse } from "next/server";
import { decodeJwt } from "jose";
import { z } from "zod";

import { clearAuthCookies } from "@/lib/auth";
import { AuthServiceUnavailableError } from "@/lib/auth/auth-service";
import {
  buildBetterAuthProxyHeaders,
  buildCookieHeader,
  fetchJwtFromSession,
  forwardSetCookies,
  getAuthAppUrl,
  setAccessTokenCookie,
  signOutSilently,
} from "@/lib/auth/better-auth-proxy";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { logger } from "@/lib/logger";
import { createRateLimiter, getClientIp } from "@/lib/auth/rate-limit";
import { logSsoAuditEvent } from "@/lib/auth/audit-log";

// Admin sign-in proxies to better-auth's /api/auth/sign-in/email and verifies
// the freshly-minted RS256 JWT carries `isAdmin: true`. If the claim is
// absent (signed-in user is not an admin), we sign the session out at
// apps/auth and return 403 — refusing to leave a non-admin user holding an
// authenticated session against the admin login form.
//
// Response shape is `{ ok: true }` to match the AdminAuthCard client form
// (`apps/web/src/components/admin/AdminAuthCard.tsx`).

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

// OWASP ASVS 2.2.1
const limiter = createRateLimiter("admin/login", {
  maxTokens: 5,
  windowMs: 60_000,
});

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

    const parsed = loginSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 400 },
      );
    }

    const normalizedEmail = parsed.data.email.toLowerCase();

    // Lookup by email purely to populate audit-log userId on rejection.
    // The actual auth decision is made by better-auth.
    const userRow = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    // ── Proxy to better-auth /api/auth/sign-in/email ────────
    const authUrl = getAuthAppUrl();
    let upstream: Response;
    try {
      upstream = await fetch(`${authUrl}/api/auth/sign-in/email`, {
        method: "POST",
        headers: buildBetterAuthProxyHeaders(request, {
          "content-type": "application/json",
          "x-forwarded-for": request.headers.get("x-forwarded-for") ?? ip,
          "user-agent": userAgent,
        }),
        body: JSON.stringify({
          email: normalizedEmail,
          password: parsed.data.password,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      logger.error({ err }, "[admin/login] better-auth network error");
      throw new AuthServiceUnavailableError();
    }

    if (!upstream.ok) {
      void logSsoAuditEvent({
        action: "admin.login.failed",
        result: "failure",
        userId: userRow?.id ?? null,
        ipAddress: ip,
        userAgent,
        metadata: {
          email: normalizedEmail,
          status: upstream.status,
          reason: userRow ? "invalid_password" : "not_found",
        },
      }).catch((err) =>
        logger.error({ error: String(err) }, "[audit-log] admin.login.failed"),
      );
      await clearAuthCookies("admin");
      // Surface the upstream status verbatim — better-auth returns 401 for
      // bad credentials, other 4xx codes (e.g. 429 internal rate-limit) for
      // distinct conditions. No transform needed; the previous ternary was
      // a no-op.
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: upstream.status },
      );
    }

    // ── Mint RS256 JWT for the new session ──────────────────
    const upstreamSetCookies =
      (
        upstream.headers as Headers & { getSetCookie?: () => string[] }
      ).getSetCookie?.() ?? [];
    const cookieHeader = buildCookieHeader(upstreamSetCookies);
    const jwt = await fetchJwtFromSession(cookieHeader);
    if (!jwt) {
      logger.error(
        "[admin/login] sign-in succeeded but /api/auth/token failed",
      );
      await signOutSilently(cookieHeader, "[admin/login]");
      await clearAuthCookies("admin");
      return NextResponse.json(
        { error: "Authentication service unavailable. Please try again." },
        { status: 503 },
      );
    }

    // ── Verify isAdmin claim ─────────────────────────────────
    // Trust the RS256 signature on the JWT minted from a session better-auth
    // just authenticated; a separate `verifyAccessToken` call would just add
    // a second JWKS round-trip for the same data. The claim itself is set
    // server-side by `apps/auth/src/lib/jwt-claims.ts` based on `User.role`.
    let claims: {
      sub?: string;
      email?: string;
      name?: string;
      isAdmin?: boolean;
    };
    try {
      claims = decodeJwt(jwt);
    } catch (err) {
      logger.error(
        { err: String(err) },
        "[admin/login] minted JWT failed to decode",
      );
      await signOutSilently(cookieHeader, "[admin/login]");
      await clearAuthCookies("admin");
      return NextResponse.json(
        { error: "Authentication service unavailable. Please try again." },
        { status: 503 },
      );
    }

    if (claims.isAdmin !== true) {
      // Sign-in succeeded but this is a non-admin user. Drop the upstream
      // session and refuse the login. Log as a distinct audit reason so
      // ops can spot accidental misuse vs a credential-stuffing attack.
      void logSsoAuditEvent({
        action: "admin.login.failed",
        result: "failure",
        userId: claims.sub ?? userRow?.id ?? null,
        ipAddress: ip,
        userAgent,
        metadata: { reason: "not_admin", email: normalizedEmail },
      }).catch((err) =>
        logger.error(
          { error: String(err) },
          "[audit-log] admin.login.failed (not_admin)",
        ),
      );
      await signOutSilently(cookieHeader, "[admin/login]");
      await clearAuthCookies("admin");
      return NextResponse.json({ error: "Not an admin" }, { status: 403 });
    }

    void logSsoAuditEvent({
      action: "admin.login.success",
      result: "success",
      userId: claims.sub ?? null,
      ipAddress: ip,
      userAgent,
      metadata: { method: "admin_password" },
    }).catch((err) =>
      logger.error({ error: String(err) }, "[audit-log] admin.login.success"),
    );

    const res = NextResponse.json({ ok: true });
    forwardSetCookies(upstream, res);
    setAccessTokenCookie(res, jwt);
    return res;
  } catch (error) {
    if (error instanceof AuthServiceUnavailableError) {
      return NextResponse.json(
        { error: "Authentication service unavailable. Please try again." },
        { status: 503 },
      );
    }
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to sign in.",
      logTag: "[admin/login]",
    });
  }
}
