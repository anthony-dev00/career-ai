import { NextResponse } from "next/server";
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
import { logSsoAuditEvent } from "@/lib/auth/audit-log";
import { createRateLimiter, getClientIp } from "@/lib/auth/rate-limit";
import { logger } from "@/lib/logger";

// Thin proxy to better-auth's /api/auth/sign-in/email. A pre-call
// SSO-enforcement check covers ThorneAI's policy that better-auth doesn't
// model. After a successful upstream sign-in we mint an RS256 JWT via
// /api/auth/token and set it as the `access_token` cookie; the middleware
// reads only that cookie. better-auth's own session cookie is forwarded
// transparently via Set-Cookie pass-through.

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

const limiter = createRateLimiter("auth/login", {
  maxTokens: process.env.NODE_ENV === "production" ? 10 : 200,
  windowMs: 60_000,
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent") ?? "";

  try {
    const rl = await limiter.check(ip);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please try again later." },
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

    // ── SSO-enforcement gate (pre-call) ─────────────────────
    // Lookup user + memberships locally so we can reject the password sign-in
    // BEFORE handing credentials to better-auth when an enforced-SSO org has
    // no active break-glass window. Mirrors the previous auth-service flow.
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (user) {
      // Single-query SSO-enforcement lookup: instead of fetching every
      // membership row first and then re-querying SsoConfig with `IN`, walk
      // the relation directly. SsoConfig.organization → OrganizationMember
      // gives Prisma a join filter we can pin to this user, and the
      // `enabled / enforceSSO / passwordFallback` filters narrow the scan
      // to the only configs that could possibly block the login. Cuts the
      // pre-call gate from two round-trips to one.
      const enforcedConfigs = await prisma.ssoConfig.findMany({
        where: {
          enabled: true,
          enforceSSO: true,
          passwordFallback: false,
          organization: {
            // Only ACTIVE memberships trigger SSO enforcement.
            // INVITED / SUSPENDED / REMOVED users should not be
            // blocked from password login to their other orgs.
            members: { some: { userId: user.id, status: "ACTIVE" } },
          },
        },
        select: {
          id: true,
          provider: true,
          organizationId: true,
          breakGlassActiveUntil: true,
        },
      });

      if (enforcedConfigs.length > 0) {
        const now = new Date();
        // Strictest-org-wins: any enforced org without an active break-glass
        // window blocks login.
        const strictest = enforcedConfigs.find(
          (c) => !c.breakGlassActiveUntil || c.breakGlassActiveUntil < now,
        );
        const breakGlassConfig = !strictest
          ? enforcedConfigs.find(
              (c) => c.breakGlassActiveUntil && c.breakGlassActiveUntil >= now,
            )
          : null;

        if (strictest) {
          void logSsoAuditEvent({
            action: "auth.login.sso_required_rejected",
            result: "failure",
            userId: user.id,
            organizationId: strictest.organizationId,
            ipAddress: ip,
            userAgent,
            metadata: { provider: strictest.provider },
          }).catch((err) =>
            logger.error(
              { error: String(err) },
              "[audit-log] auth.login.sso_required_rejected failed",
            ),
          );

          await clearAuthCookies("user");
          return NextResponse.json(
            {
              error: "Your organization requires SSO login.",
              code: "sso_required",
              ssoConfigId: strictest.id,
              provider: strictest.provider,
            },
            { status: 403 },
          );
        }

        if (breakGlassConfig) {
          void logSsoAuditEvent({
            action: "auth.login.break_glass_used",
            result: "success",
            userId: user.id,
            organizationId: breakGlassConfig.organizationId,
            ipAddress: ip,
            userAgent,
          }).catch((err) =>
            logger.error(
              { error: String(err) },
              "[audit-log] auth.login.break_glass_used failed",
            ),
          );
        }
      }
    }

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
      logger.error({ err }, "[auth/login] better-auth network error");
      throw new AuthServiceUnavailableError();
    }

    if (!upstream.ok) {
      // Failure — surface better-auth's status (401 wrong creds, 429 internal
      // limit, etc.) but keep the response shape stable so the UI's existing
      // error handling continues to work.
      void logSsoAuditEvent({
        action: "auth.login.failure",
        result: "failure",
        userId: user?.id ?? null,
        ipAddress: ip,
        userAgent,
        metadata: { email: normalizedEmail, status: upstream.status },
      }).catch((err) =>
        logger.error(
          { error: String(err) },
          "[audit-log] auth.login.failure failed",
        ),
      );
      await clearAuthCookies("user");
      // Surface auth-specific failures verbatim (401 = bad creds, 429 =
      // rate limited). For genuine infrastructure failures (5xx coming
      // from apps/auth = DB blip, internal exception), DON'T return the
      // 5xx with a "bad credentials" copy — that's confusing UX and an
      // unstable contract. Map to 503 with a stable `code` so the UI
      // can show "auth service unavailable, try again" instead of
      // "invalid email or password" for what wasn't a credential issue.
      if (upstream.status >= 500) {
        return NextResponse.json(
          {
            error: "Authentication service is temporarily unavailable.",
            code: "auth_service_unavailable",
          },
          { status: 503 },
        );
      }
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
      // Sign-in succeeded upstream but JWT mint failed — surface 503 rather
      // than leaving the client with a half-set session. better-auth's
      // session cookie is dropped on the floor since we're not forwarding it.
      // Best-effort revoke the upstream `sessions` row too, so it doesn't
      // outlive the failed login by 30 days while the browser holds nothing.
      logger.error("[auth/login] sign-in succeeded but /api/auth/token failed");
      await signOutSilently(cookieHeader, "[auth/login]");
      await clearAuthCookies("user");
      return NextResponse.json(
        { error: "Authentication service unavailable. Please try again." },
        { status: 503 },
      );
    }

    void logSsoAuditEvent({
      action: "auth.login.success",
      result: "success",
      userId: user?.id ?? null,
      ipAddress: ip,
      userAgent,
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit-log] auth.login.success failed",
      ),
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
      logTag: "[auth/login]",
    });
  }
}
