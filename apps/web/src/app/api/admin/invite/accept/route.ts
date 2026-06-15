import { NextRequest, NextResponse } from "next/server";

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
import { emitAdminAuditEvent } from "@/lib/audit/log";
import { acceptInviteSchema } from "@/lib/admin/admins/schemas";
import { createRateLimiter, getClientIp } from "@/lib/auth/rate-limit";
import { apiErrorResponse } from "@/lib/server/api-errors";

// Admin invite redemption provisions through better-auth.
//
// Flow:
//   1. Validate the invite (single-use, not expired, not revoked, has
//      adminRole — which marks it as an admin invite on the unified
//      UserInvite table).
//   2. Reject if a User already exists for the invited email with role="admin".
//   3. better-auth /api/auth/sign-up/email creates the User + credential.
//   4. Promote the User to role="admin", adminRole=invite.adminRole.
//   5. Mark the invite redeemed + write audit log.
//   6. Mint the RS256 JWT — User.role="admin" → claims.isAdmin=true.

const limiter = createRateLimiter("admin/invite-accept", {
  maxTokens: 10,
  windowMs: 60_000,
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent") ?? "";

  try {
    const rl = await limiter.check(ip);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) },
        },
      );
    }

    const body = await req.json().catch(() => ({}));
    const result = acceptInviteSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: "Validation failed", details: result.error.flatten() },
        { status: 400 },
      );
    }

    const { token, password } = result.data;

    const invite = await prisma.userInvite.findUnique({
      where: { token },
      select: {
        id: true,
        email: true,
        name: true,
        adminRole: true,
        expiresAt: true,
        redeemedAt: true,
        revokedAt: true,
      },
    });

    if (!invite || !invite.adminRole) {
      return NextResponse.json(
        { error: "Invalid invite token." },
        { status: 404 },
      );
    }
    if (invite.revokedAt) {
      return NextResponse.json({ error: "Invite revoked." }, { status: 410 });
    }
    if (invite.redeemedAt) {
      return NextResponse.json(
        { error: "Invite already used." },
        { status: 410 },
      );
    }
    if (invite.expiresAt < new Date()) {
      return NextResponse.json({ error: "Invite expired." }, { status: 410 });
    }

    const normalizedEmail = invite.email.toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, role: true },
    });
    if (existingUser && existingUser.role === "admin") {
      return NextResponse.json(
        { error: "Account already exists." },
        { status: 409 },
      );
    }

    // ── better-auth sign-up ─────────────────────────────────
    const authUrl = getAuthAppUrl();
    let upstream: Response;
    try {
      upstream = await fetch(`${authUrl}/api/auth/sign-up/email`, {
        method: "POST",
        headers: buildBetterAuthProxyHeaders(req, {
          "content-type": "application/json",
          "x-forwarded-for": req.headers.get("x-forwarded-for") ?? ip,
          "user-agent": userAgent,
        }),
        body: JSON.stringify({
          email: normalizedEmail,
          password,
          name: invite.name,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      logger.error({ err }, "[admin/invite/accept] better-auth network error");
      throw new AuthServiceUnavailableError();
    }

    if (!upstream.ok) {
      const text = await upstream.text();
      let message = "Unable to accept invite.";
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

    const newUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (!newUser) {
      logger.error(
        { email: normalizedEmail },
        "[admin/invite/accept] sign-up succeeded but User row not found",
      );
      // Revoke upstream session — better-auth's `sessions` row would
      // otherwise outlive this failed redemption by 30 days.
      await signOutSilently(cookieHeader, "[admin/invite/accept]");
      await clearAuthCookies("admin");
      return NextResponse.json(
        { error: "Authentication service unavailable. Please try again." },
        { status: 503 },
      );
    }

    // ── Promote to admin + redeem invite (atomic) ──
    try {
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: newUser.id },
          data: {
            role: "admin",
            adminRole: invite.adminRole,
            emailVerified: true,
          },
        });

        await tx.userInvite.update({
          where: { id: invite.id },
          data: { redeemedAt: new Date(), userId: newUser.id },
        });
      });
    } catch (err) {
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code: string }).code === "P2002"
      ) {
        // P2002 means the unique-OWNER index rejected the promote (or a
        // concurrent invite-accept beat us). The newly-created User exists
        // and the email is taken — the user is left as a regular user. Sign
        // out the upstream session so they don't hold admin-less auth.
        await signOutSilently(cookieHeader, "[admin/invite/accept]");
        await clearAuthCookies("admin");
        return NextResponse.json(
          { error: "Account already exists." },
          { status: 409 },
        );
      }
      // Non-P2002 transaction failure: clean up the orphan and fail closed.
      // The User+Account rows exist but the invite isn't redeemed — leaving
      // them around blocks the next attempt by colliding on email.
      await signOutSilently(cookieHeader, "[admin/invite/accept]");
      await prisma.user
        .delete({ where: { id: newUser.id } })
        .catch((e) =>
          logger.warn(
            { err: String(e), userId: newUser.id },
            "[admin/invite/accept] orphan cleanup after promote failure failed",
          ),
        );
      throw err;
    }

    await emitAdminAuditEvent({
      event: "ADMIN_INVITE_ACCEPTED",
      organizationId: null,
      actorId: newUser.id,
      targetUserId: newUser.id,
      metadata: {
        inviteId: invite.id,
        email: normalizedEmail,
        role: String(invite.adminRole),
      },
    });

    // ── Mint JWT — User.role="admin" → claims.isAdmin=true ──
    const jwt = await fetchJwtFromSession(cookieHeader);
    if (!jwt) {
      logger.error(
        "[admin/invite/accept] redeem succeeded but /api/auth/token failed",
      );
      // The invite is already redeemed and the User is promoted at this
      // point — deleting the User would lose the audit trail and require
      // an admin to manually re-invite. Just revoke the upstream session
      // so the user doesn't hold a session-without-cookie; they can sign
      // in normally with their just-set password.
      await signOutSilently(cookieHeader, "[admin/invite/accept]");
      await clearAuthCookies("admin");
      return NextResponse.json(
        { error: "Authentication service unavailable. Please try again." },
        { status: 503 },
      );
    }

    const res = NextResponse.json({ data: { ok: true } });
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
      fallbackMessage: "Failed to accept invite.",
      logTag: "[admin/invite/accept]",
    });
  }
}
