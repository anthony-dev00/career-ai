import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { sendPasswordResetEmail } from "@/lib/resend";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { createRateLimiter, getClientIp } from "@/lib/auth/rate-limit";
import { logSsoAuditEvent } from "@/lib/auth/audit-log";
import { emitAuditEvent } from "@/lib/audit/log";

const schema = z.object({
  email: z.string().email(),
});

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// Per-email cooldown: 2 requests per 30 seconds per account. This is the
// sole rate limit for this route — keyed by email rather than IP so shared
// networks (schools, offices) don't starve each other, while still
// preventing inbox spam for any single account.
const emailCooldown = createRateLimiter("auth/forget-password/email", {
  maxTokens: 2,
  windowMs: 30_000,
});

// Per-IP rate limit to bound email enumeration attempts from a single source.
const ipLimiter = createRateLimiter("auth/forget-password/ip", {
  maxTokens: 10,
  windowMs: 60_000,
});

function getAppUrl() {
  const base =
    process.env.APP_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000";
  return base.replace(/\/+$/, "");
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent") ?? "";

  try {
    const ipRl = await ipLimiter.check(ip);
    if (!ipRl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil(ipRl.retryAfterMs / 1000)),
          },
        },
      );
    }

    const parsed = schema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase();

    // Per-email cooldown BEFORE user lookup to prevent email enumeration.
    // Without this ordering, attackers can distinguish existing accounts
    // (eventually 429) from non-existent ones (always 200).
    const perEmail = await emailCooldown.check(`email:${email}`);
    if (!perEmail.allowed) {
      const retrySec = Math.max(1, Math.ceil(perEmail.retryAfterMs / 1000));
      return NextResponse.json(
        {
          error: "cooldown",
          message: `Please wait ${retrySec} seconds before requesting another reset email.`,
          retryAfterSec: retrySec,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retrySec) },
        },
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true },
    });

    // Always return the same response to avoid leaking whether an account exists
    if (!user) {
      return NextResponse.json({ ok: true });
    }

    // --- SSO gate: check if user's org enforces SSO without password fallback ---
    const memberships = await prisma.organizationMember.findMany({
      where: { userId: user.id },
      select: { organizationId: true },
    });

    if (memberships.length > 0) {
      const orgIds = memberships.map((m) => m.organizationId);
      const enforcedSsoConfig = await prisma.ssoConfig.findFirst({
        where: {
          organizationId: { in: orgIds },
          enabled: true,
          enforceSSO: true,
          passwordFallback: false,
          OR: [
            { breakGlassActiveUntil: null },
            { breakGlassActiveUntil: { lt: new Date() } },
          ],
        },
        select: { id: true },
      });

      if (enforcedSsoConfig) {
        // SSO-only org — silently skip email send, return same response
        void logSsoAuditEvent({
          action: "auth.password_reset.sso_blocked",
          result: "failure",
          userId: user.id,
          organizationId: orgIds[0],
          ipAddress: ip,
          userAgent,
          metadata: { email },
        }).catch((err) =>
          logger.error({ error: String(err) }, "[audit-log] auth.password_reset.sso_blocked failed"),
        );

        return NextResponse.json({ ok: true });
      }
    }

    const expiresAt = new Date(Date.now() + ONE_DAY_MS);
    await prisma.passwordResetToken.deleteMany({
      where: { userId: user.id },
    });

    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    const resetUrl = `${getAppUrl()}/auth/reset-password/${rawToken}`;

    void sendPasswordResetEmail({
      to: user.email,
      name: user.name ?? "there",
      resetUrl,
      expiresAt,
    }).catch((error) => {
      logger.error({ error: String(error) }, "[auth/forget-password] failed to send password reset email");
    });

    void logSsoAuditEvent({
      action: "auth.password_reset.requested",
      result: "success",
      userId: user.id,
      ipAddress: ip,
      userAgent,
      metadata: { email },
    }).catch((err) =>
      logger.error({ error: String(err) }, "[audit-log] auth.password_reset.requested failed"),
    );

    // Human-readable audit row for OrganizationAuditLog. Surfaces in the
    // org-admin and Thorne-staff audit UIs so operators can spot reset-
    // request floods on a specific account.
    void emitAuditEvent({
      event: "AUTH_PASSWORD_RESET_REQUESTED",
      organizationId: memberships[0]?.organizationId ?? null,
      actorId: user.id,
      targetUserId: user.id,
      ipAddress: ip,
      userAgent,
      metadata: { email },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] AUTH_PASSWORD_RESET_REQUESTED emit failed",
      ),
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to process password reset request.",
      logTag: "[auth/forget-password]",
    });
  }
}
