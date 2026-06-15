import { NextResponse } from "next/server";
import { z } from "zod";

import { AdminRole } from "@thorneai/db";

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
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { createRateLimiter, getClientIp } from "@/lib/auth/rate-limit";

// Bootstrap "first OWNER admin" flow runs purely on better-auth. The only
// source of truth for admin users is `User.role="admin"` +
// `User.adminRole=OWNER`.
//
// Flow:
//   1. Atomically reject if any User with role="admin" already exists. The
//      OWNER invariant is enforced by the partial unique index
//      `users_admin_role_owner_unique` — this code is the advisory check
//      that surfaces a friendly 403 before Postgres rejects.
//   2. Call better-auth `/api/auth/sign-up/email` to create the User row
//      with default `role="user"` and a properly-hashed credential row in
//      the `accounts` table (better-auth owns password hashing format —
//      DO NOT pre-hash here).
//   3. Promote the new User row to `role="admin"` + `adminRole=OWNER`.
//   4. Mint the RS256 JWT — by now `User.role="admin"` so apps/auth's
//      `buildJwtPayload` emits `isAdmin: true`.

const signupSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
});

const limiter = createRateLimiter("admin/signup", {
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

    const parsed = signupSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const normalizedEmail = parsed.data.email.toLowerCase();

    // ── Step 1: enforce "no admin yet" advisory ─────────────
    // The partial unique index `users_admin_role_owner_unique` is the actual
    // invariant. A P2002 from Postgres is converted to 403 below.
    const userAdminCount = await prisma.user.count({
      where: { role: "admin" },
    });
    if (userAdminCount > 0) {
      return NextResponse.json(
        { error: "Admin already exists" },
        { status: 403 },
      );
    }

    // ── Step 2: better-auth sign-up ─────────────────────────
    const authUrl = getAuthAppUrl();
    let upstream: Response;
    try {
      upstream = await fetch(`${authUrl}/api/auth/sign-up/email`, {
        method: "POST",
        headers: buildBetterAuthProxyHeaders(request, {
          "content-type": "application/json",
          "x-forwarded-for": request.headers.get("x-forwarded-for") ?? ip,
          "user-agent": userAgent,
        }),
        body: JSON.stringify({
          email: normalizedEmail,
          password: parsed.data.password,
          name: parsed.data.name,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      logger.error({ err }, "[admin/signup] better-auth network error");
      throw new AuthServiceUnavailableError();
    }

    if (!upstream.ok) {
      // 422 = validation failure (e.g. password policy), 409 = duplicate
      // email — better-auth's own envelope. Surface it.
      const text = await upstream.text();
      let message = "Unable to create admin.";
      try {
        const body = text.length ? JSON.parse(text) : null;
        if (body && typeof body === "object" && "message" in body) {
          message = String((body as { message?: unknown }).message ?? message);
        }
      } catch {
        /* keep default */
      }
      return NextResponse.json({ error: message }, { status: upstream.status });
    }

    const upstreamSetCookies =
      (
        upstream.headers as Headers & { getSetCookie?: () => string[] }
      ).getSetCookie?.() ?? [];
    const cookieHeader = buildCookieHeader(upstreamSetCookies);

    // ── Step 3: promote to OWNER admin ─────────────────────
    const newUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, name: true, email: true },
    });

    if (!newUser) {
      logger.error(
        { email: normalizedEmail },
        "[admin/signup] sign-up succeeded but User row not found",
      );
      // Revoke the upstream session before clearing local cookies. Otherwise
      // better-auth's session row outlives this failure by 30 days while the
      // browser holds nothing — orphaned auth state.
      await signOutSilently(cookieHeader, "[admin/signup]");
      await clearAuthCookies("admin");
      return NextResponse.json(
        { error: "Authentication service unavailable. Please try again." },
        { status: 503 },
      );
    }

    try {
      await prisma.user.update({
        where: { id: newUser.id },
        data: {
          role: "admin",
          adminRole: AdminRole.OWNER,
          emailVerified: true,
        },
      });
    } catch (err) {
      // P2002 here means the partial unique index `users_admin_role_owner_unique`
      // rejected the OWNER assignment — a concurrent signup beat us. The
      // current request's User row stays — it's a normal non-admin user
      // whose email is now valid in the system; deleting it would surprise
      // a caller who expects "email already taken" semantics on retry. We
      // still revoke this request's upstream session so the requester
      // doesn't end up holding admin-cookie-less authenticated session.
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code: string }).code === "P2002"
      ) {
        await signOutSilently(cookieHeader, "[admin/signup]");
        await clearAuthCookies("admin");
        return NextResponse.json(
          { error: "Admin already exists" },
          { status: 403 },
        );
      }
      // Non-P2002 promote failure (Postgres outage, schema drift, etc.):
      // clean up the orphan and fail closed.
      await signOutSilently(cookieHeader, "[admin/signup]");
      await prisma.user
        .delete({ where: { id: newUser.id } })
        .catch((e) =>
          logger.warn(
            { err: String(e), userId: newUser.id },
            "[admin/signup] orphan cleanup after promote failure failed",
          ),
        );
      throw err;
    }

    // ── Step 4: mint JWT (now with isAdmin=true) ───────────
    const jwt = await fetchJwtFromSession(cookieHeader);
    if (!jwt) {
      logger.error(
        "[admin/signup] sign-up + promote succeeded but /api/auth/token failed",
      );
      // JWT mint failure leaves the User+Account+upstream session intact.
      // Sign-out + delete user so the next signup attempt can succeed cleanly
      // rather than colliding on the email.
      await signOutSilently(cookieHeader, "[admin/signup]");
      await prisma.user
        .delete({ where: { id: newUser.id } })
        .catch((e) =>
          logger.warn(
            { err: String(e), userId: newUser.id },
            "[admin/signup] orphan cleanup after JWT mint failure failed",
          ),
        );
      await clearAuthCookies("admin");
      return NextResponse.json(
        { error: "Authentication service unavailable. Please try again." },
        { status: 503 },
      );
    }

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
      fallbackMessage: "Unable to create admin.",
      logTag: "[admin/signup]",
    });
  }
}
