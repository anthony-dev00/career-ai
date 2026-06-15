import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { hashPassword } from "@better-auth/utils/password";

import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import {
  createRateLimiter,
  getClientIp,
} from "@/lib/auth/rate-limit";
import { logSsoAuditEvent } from "@/lib/auth/audit-log";
import { emitAuditEvent } from "@/lib/audit/log";
import { logger } from "@/lib/logger";

const schema = z.object({
  /** Raw token from the URL — can be either a cuid (legacy) or base64url (new). */
  id: z.string().min(1),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be at most 128 characters.")
    .refine((pw) => /[a-zA-Z]/.test(pw), "Password must contain at least one letter.")
    .refine((pw) => /[0-9]/.test(pw), "Password must contain at least one number."),
});

const limiter = createRateLimiter("auth/reset-password", {
  maxTokens: 10,
  windowMs: 60_000,
});

/**
 * Sentinel thrown inside the reset-password transaction when the user has
 * no `Account` row with `providerId="credential"`. Caught at the outer
 * boundary to surface a distinct 403 error rather than rolling back as a
 * 500 — this is a real user-facing condition (SSO-only accounts) not a bug.
 */
class NoCredentialAccountError extends Error {
  constructor() {
    super("no_credential_account");
    this.name = "NoCredentialAccountError";
  }
}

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

    const parsed = schema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    // Look up by tokenHash first (new tokens). Fall back to id lookup
    // for legacy cuid-based tokens created before the migration. This ensures
    // existing password reset emails continue to work during the transition.
    const incomingToken = parsed.data.id;
    const tokenHash = crypto.createHash("sha256").update(incomingToken).digest("hex");

    type TokenRecord = { id: string; userId: string; expiresAt: Date };

    let token: TokenRecord | null = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true },
    });

    // Legacy fallback: token might be a cuid (old schema, no tokenHash)
    // TODO(2026-07-15): Remove legacy cuid fallback after migration window closes.
    if (!token) {
      token = await prisma.passwordResetToken.findUnique({
        where: { id: incomingToken },
        select: { id: true, userId: true, expiresAt: true },
      });
    }

    if (!token) {
      return NextResponse.json(
        { error: "Invalid or expired reset token." },
        { status: 400 },
      );
    }

    if (token.expiresAt < new Date()) {
      await prisma.passwordResetToken.delete({ where: { id: token.id } }).catch(() => null);
      return NextResponse.json(
        { error: "Invalid or expired reset token." },
        { status: 400 },
      );
    }

    // --- SSO gate: check if user's org enforces SSO without password fallback ---
    const memberships = await prisma.organizationMember.findMany({
      where: { userId: token.userId },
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
        select: { id: true, organizationId: true },
      });

      if (enforcedSsoConfig) {
        void logSsoAuditEvent({
          action: "auth.password_reset.sso_blocked",
          result: "failure",
          userId: token.userId,
          organizationId: enforcedSsoConfig.organizationId,
          ipAddress: ip,
          userAgent,
        }).catch((err) =>
          logger.error({ error: String(err) }, "[audit-log] auth.password_reset.sso_blocked failed"),
        );

        return NextResponse.json(
          {
            error: "sso_required",
            code: "sso_required",
            message: "Your organization requires single sign-on. Password reset is disabled.",
          },
          { status: 403 },
        );
      }
    }

    // ── Write the new password to better-auth's credential row ──
    // Better-auth verifies sign-ins against `Account.password` (providerId
    // "credential") using @better-auth/utils/password's scrypt format. The
    // legacy `User.passwordHash` column is dead — writing to it leaves the
    // user unable to sign in until they reset again.
    //
    // SSO-only users won't have a credential Account row. We surface a clear
    // error rather than silently creating one (their org's SSO-required
    // policy was already checked above; reaching this branch means the org
    // *allows* password fallback but the user historically signed in only
    // via SSO). They need an admin to invite them via password flow.
    const passwordHash = await hashPassword(parsed.data.password);

    try {
      await prisma.$transaction(async (tx) => {
        const updated = await tx.account.updateMany({
          where: {
            providerId: "credential",
            accountId: token.userId,
            userId: token.userId,
          },
          data: { password: passwordHash },
        });

        if (updated.count === 0) {
          // No credential row exists. Throw to roll back and surface a
          // tailored error — distinct from the generic "invalid token"
          // 400 the client gets above.
          throw new NoCredentialAccountError();
        }

        await tx.passwordResetToken.deleteMany({
          where: { userId: token.userId },
        });
      });
    } catch (err) {
      if (err instanceof NoCredentialAccountError) {
        return NextResponse.json(
          {
            error: "no_credential_account",
            code: "no_credential_account",
            message:
              "Password reset is unavailable for this account. Contact your administrator to set up password access.",
          },
          { status: 403 },
        );
      }
      throw err;
    }

    void logSsoAuditEvent({
      action: "auth.password_reset.completed",
      result: "success",
      userId: token.userId,
      ipAddress: ip,
      userAgent,
    }).catch((err) =>
      logger.error({ error: String(err) }, "[audit-log] auth.password_reset.completed failed"),
    );

    // Human-readable audit row mirroring the AUTH_PASSWORD_RESET_REQUESTED
    // emission on /api/auth/forget-password. Without this, the audit UI's
    // "completed" filter is empty even after a successful reset round-trip.
    // The org pivot uses the user's first membership (matches the same
    // single-org assumption forget-password uses); audit consumers that
    // need multi-org fanout can dual-emit per membership.
    void emitAuditEvent({
      event: "AUTH_PASSWORD_RESET_COMPLETED",
      organizationId: memberships[0]?.organizationId ?? null,
      actorId: token.userId,
      targetUserId: token.userId,
      ipAddress: ip,
      userAgent,
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] AUTH_PASSWORD_RESET_COMPLETED emit failed",
      ),
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to reset password.",
      logTag: "[auth/reset-password]",
    });
  }
}
