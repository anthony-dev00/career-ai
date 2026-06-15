import { NextResponse } from "next/server";
import { z } from "zod";

import {
  buildBetterAuthProxyHeaders,
  buildCookieHeader,
  fetchJwtFromSession,
  forwardSetCookies,
  getAuthAppUrl,
  setAccessTokenCookie,
  signOutSilently,
} from "@/lib/auth/better-auth-proxy";
import { AuthServiceUnavailableError } from "@/lib/auth/auth-service";
import { createRateLimiter, getClientIp } from "@/lib/auth/rate-limit";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import {
  ensureCreditWallet,
  refreshWalletIfNeeded,
} from "@/lib/server/credits";
import { OrganizationMemberStatus, UserStatus } from "@thorneai/db";
import { apiErrorResponse } from "@/lib/server/api-errors";

// Invite redemption: call better-auth's /sign-up/email (new user) or
// /sign-in/email (existing user) so the Account row carries the hash
// better-auth uses for password verification. Local Prisma mutations layer
// on top to record OrganizationMember + redeem the invite. better-auth
// owns the credential hash; the legacy password-on-User column is unused.

/**
 * Thrown inside the redemption transaction when a concurrent redeemer wins
 * the `WHERE redeemedAt IS NULL` race. Causes the whole tx to roll back so
 * the loser cannot leave a half-redeemed state behind.
 */
class InviteAlreadyRedeemedError extends Error {
  constructor() {
    super("invite_redeemed_concurrently");
    this.name = "InviteAlreadyRedeemedError";
  }
}

// ─── Error codes ──────────────────────────────────────────────────────
type ErrorCode =
  | "body_not_json"
  | "token_missing"
  | "token_invalid_format"
  | "password_too_short"
  | "password_too_long"
  | "password_missing_letter"
  | "password_missing_number"
  | "invite_not_found"
  | "invite_revoked"
  | "invite_already_used"
  | "invite_expired"
  | "invalid_credentials"
  | "already_member"
  | "rate_limited"
  | "auth_service_unavailable"
  | "server_error";

interface ErrorBody {
  error: string;
  code: ErrorCode;
  details?: {
    fieldErrors?: Record<string, string[]>;
    formErrors?: string[];
  };
}

function errorResponse(
  status: number,
  code: ErrorCode,
  message: string,
  details?: ErrorBody["details"],
) {
  const body: ErrorBody = { error: message, code };
  if (details) body.details = details;
  return NextResponse.json(body, { status });
}

const completeSchema = z.object({
  token: z
    .string({ required_error: "Invite token is missing." })
    .min(10, "Invite token is too short."),
  password: z
    .string({ required_error: "Password is required." })
    .min(1, "Password is required."),
});

function validateNewPasswordComplexity(
  password: string,
): { ok: true } | { ok: false; code: ErrorCode; message: string } {
  if (password.length < 8) {
    return {
      ok: false,
      code: "password_too_short",
      message: "Password must be at least 8 characters.",
    };
  }
  if (password.length > 128) {
    return {
      ok: false,
      code: "password_too_long",
      message: "Password must be at most 128 characters.",
    };
  }
  if (!/[a-zA-Z]/.test(password)) {
    return {
      ok: false,
      code: "password_missing_letter",
      message: "Password must contain at least one letter.",
    };
  }
  if (!/[0-9]/.test(password)) {
    return {
      ok: false,
      code: "password_missing_number",
      message: "Password must contain at least one number.",
    };
  }
  return { ok: true };
}

function classifyZodError(fieldErrors: Record<string, string[]>): {
  code: ErrorCode;
  message: string;
} {
  const tokenMsgs = fieldErrors.token ?? [];
  const passwordMsgs = fieldErrors.password ?? [];

  if (tokenMsgs.some((m) => m.includes("missing"))) {
    return { code: "token_missing", message: tokenMsgs[0] };
  }
  if (tokenMsgs.length > 0) {
    return { code: "token_invalid_format", message: tokenMsgs[0] };
  }

  const msg = passwordMsgs[0];
  if (!msg) {
    return { code: "password_too_short", message: "Password is invalid." };
  }
  if (msg.includes("at least 8")) {
    return { code: "password_too_short", message: msg };
  }
  if (msg.includes("at most 128")) {
    return { code: "password_too_long", message: msg };
  }
  if (msg.includes("letter")) {
    return { code: "password_missing_letter", message: msg };
  }
  if (msg.includes("number")) {
    return { code: "password_missing_number", message: msg };
  }
  return { code: "password_too_short", message: msg };
}

const limiter = createRateLimiter("auth/invite", {
  maxTokens: 10,
  windowMs: 60_000,
});

/**
 * Sign in or sign up against better-auth. Returns the upstream Response
 * (with Set-Cookie headers) on success. Caller is responsible for handling
 * non-2xx responses.
 */
async function callBetterAuth(
  request: Request,
  path: "/api/auth/sign-up/email" | "/api/auth/sign-in/email",
  body: Record<string, unknown>,
  forwardedFor: string,
  userAgent: string,
): Promise<Response> {
  const authUrl = getAuthAppUrl();
  return fetch(`${authUrl}${path}`, {
    method: "POST",
    headers: buildBetterAuthProxyHeaders(request, {
      "content-type": "application/json",
      "x-forwarded-for": forwardedFor,
      "user-agent": userAgent,
    }),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent") ?? "";

  try {
    const rl = await limiter.check(ip);
    if (!rl.allowed) {
      return NextResponse.json<ErrorBody>(
        {
          error: "Too many attempts. Please wait a minute and try again.",
          code: "rate_limited",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)),
          },
        },
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return errorResponse(
        400,
        "body_not_json",
        "Request body must be valid JSON.",
      );
    }

    const parsed = completeSchema.safeParse(rawBody);
    if (!parsed.success) {
      const flat = parsed.error.flatten();
      const { code, message } = classifyZodError(flat.fieldErrors);
      return errorResponse(400, code, message, {
        fieldErrors: flat.fieldErrors,
        formErrors: flat.formErrors,
      });
    }

    const invite = await prisma.userInvite.findUnique({
      where: { token: parsed.data.token },
      include: { organization: true },
    });

    if (!invite || !invite.organizationId || invite.adminRole !== null) {
      // This endpoint redeems org-scoped invites only. Admin invites
      // (adminRole set, organizationId null) flow through
      // /api/admin/invite/accept.
      return errorResponse(
        404,
        "invite_not_found",
        "This invite link is invalid or has been removed. Ask your admin to send you a new one.",
      );
    }

    // Capture organizationId as a non-null local so it stays narrowed inside
    // the transaction closure (TS can't track invite.organizationId there).
    const inviteOrganizationId: string = invite.organizationId;

    // Normalize the invite email ONCE up-front. Better-auth canonicalises
    // emails to lowercase on sign-up, so every downstream Prisma lookup +
    // upsert that compares against the invite email must use the same
    // lowercased form. Mirrors the pattern in admin/login + admin/signup.
    const inviteEmail: string = invite.email.toLowerCase();

    const now = new Date();
    if (invite.revokedAt) {
      return errorResponse(
        410,
        "invite_revoked",
        "This invite has been revoked. Ask your admin to send you a new one.",
      );
    }
    if (invite.redeemedAt) {
      return errorResponse(
        410,
        "invite_already_used",
        "This invite has already been used. Try signing in instead.",
      );
    }
    if (invite.expiresAt < now) {
      return errorResponse(
        410,
        "invite_expired",
        "This invite has expired. Ask your admin to send you a new one.",
      );
    }

    const existing = await prisma.user.findUnique({
      where: { email: inviteEmail },
      select: { id: true, name: true },
    });

    let userId: string;
    let upstream: Response;

    if (existing) {
      // Existing user — sign in via better-auth to verify the password and
      // mint a session.
      try {
        upstream = await callBetterAuth(
          request,
          "/api/auth/sign-in/email",
          { email: inviteEmail, password: parsed.data.password },
          request.headers.get("x-forwarded-for") ?? ip,
          userAgent,
        );
      } catch (err) {
        logger.error({ err }, "[auth/invite] sign-in upstream error");
        throw new AuthServiceUnavailableError();
      }

      if (!upstream.ok) {
        return errorResponse(
          401,
          "invalid_credentials",
          "This email already has an account. Enter your existing password to join this organization.",
        );
      }
      userId = existing.id;

      const alreadyMember = await prisma.organizationMember.findFirst({
        where: {
          organizationId: inviteOrganizationId,
          userId,
          status: OrganizationMemberStatus.ACTIVE,
        },
        select: { id: true },
      });
      if (alreadyMember) {
        return errorResponse(
          409,
          "already_member",
          "You're already a member of this organization. Try signing in instead.",
        );
      }
    } else {
      // New account — enforce current password complexity before creating.
      const check = validateNewPasswordComplexity(parsed.data.password);
      if (!check.ok) {
        return errorResponse(400, check.code, check.message);
      }

      try {
        upstream = await callBetterAuth(
          request,
          "/api/auth/sign-up/email",
          {
            email: inviteEmail,
            password: parsed.data.password,
            name: invite.name ?? inviteEmail,
          },
          request.headers.get("x-forwarded-for") ?? ip,
          userAgent,
        );
      } catch (err) {
        logger.error({ err }, "[auth/invite] sign-up upstream error");
        throw new AuthServiceUnavailableError();
      }

      if (!upstream.ok) {
        const upstreamText = await upstream.text().catch(() => "");
        logger.error(
          { status: upstream.status, body: upstreamText },
          "[auth/invite] sign-up failed upstream",
        );
        return errorResponse(
          502,
          "auth_service_unavailable",
          "Unable to create account. Please try again.",
        );
      }

      // Read the new user id from the sign-up response body.
      const signUpBody = (await upstream
        .clone()
        .json()
        .catch(() => null)) as { user?: { id?: string } } | null;
      const upstreamUserId = signUpBody?.user?.id;
      if (!upstreamUserId) {
        logger.error("[auth/invite] sign-up succeeded without user.id");
        return errorResponse(
          502,
          "auth_service_unavailable",
          "Unable to create account. Please try again.",
        );
      }
      userId = upstreamUserId;
    }

    // Local enrichment — runs after better-auth handled the credential side.
    const member = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          activeOrganizationId: inviteOrganizationId,
          // Lock the account to ACTIVE on first invite redemption. better-auth
          // sets emailVerified=true on sign-up; mirror to the legacy mirror
          // column so existing UI checks keep working.
          ...(existing
            ? {}
            : { status: UserStatus.ACTIVE, emailVerifiedAt: now }),
        },
      });

      const memberRecord = await tx.organizationMember.upsert({
        where: {
          organizationId_invitedEmail: {
            organizationId: inviteOrganizationId,
            invitedEmail: inviteEmail,
          },
        },
        // The matching INVITED member row was created at invite time with
        // isIDD already set (see /api/invites/bulk + /api/curriculum/manage/
        // invite). The create branch only fires if that row was hand-deleted
        // — propagate from the invite as a safety net so the IDD flag isn't
        // silently lost.
        create: {
          organizationId: inviteOrganizationId,
          userId,
          invitedEmail: inviteEmail,
          status: OrganizationMemberStatus.ACTIVE,
          isIDD: invite.isIDD,
          joinedAt: now,
        },
        update: {
          userId,
          status: OrganizationMemberStatus.ACTIVE,
          joinedAt: now,
        },
        select: { role: true },
      });

      // Auto-enroll in any ACTIVE classes the teacher queued for this pending
      // invite. We deliberately filter `class.isActive: true` here so we don't
      // create enrollment rows pointing at deactivated classes (which would be
      // unreachable from every management API). The deleteMany below uses the
      // broader email+org scope so stale pending rows for now-inactive classes
      // are still cleaned up — leaving them around just pollutes the table.
      const pendingClassEnrollments = await tx.pendingClassEnrollment.findMany({
        where: {
          organizationId: inviteOrganizationId,
          invitedEmail: inviteEmail,
          class: { isActive: true },
        },
        select: { id: true, classId: true },
      });
      if (pendingClassEnrollments.length > 0) {
        await tx.classEnrollment.createMany({
          data: pendingClassEnrollments.map((p) => ({
            classId: p.classId,
            studentId: userId,
          })),
          skipDuplicates: true,
        });
      }
      // Always drain pending rows for this email+org, including ones we
      // didn't enroll because the target class is inactive.
      await tx.pendingClassEnrollment.deleteMany({
        where: {
          organizationId: inviteOrganizationId,
          invitedEmail: inviteEmail,
        },
      });

      // Race guard: two concurrent redemptions of the same token would
      // BOTH pass the early `invite.redeemedAt === null` check (line 251)
      // since the read happens outside the transaction. Without
      // `WHERE redeemedAt IS NULL`, the second write would overwrite
      // `redeemedAt` and `userId` to the second redeemer's values — the
      // OrgMember upsert dedups but the invite itself ends up pointing
      // at the wrong user. updateMany + count assertion makes the second
      // call observable so we can roll back the transaction.
      const claim = await tx.userInvite.updateMany({
        where: { id: invite.id, redeemedAt: null },
        data: { redeemedAt: now, userId },
      });
      if (claim.count === 0) {
        // Another redemption won the race. Throw inside the tx so all
        // member/user mutations roll back; caller surfaces 410.
        throw new InviteAlreadyRedeemedError();
      }

      return memberRecord;
    });

    await ensureCreditWallet({
      userId,
      organizationId: inviteOrganizationId,
    }).then((wallet) => refreshWalletIfNeeded(wallet, inviteOrganizationId));

    // Mint the access_token cookie carrying the RS256 JWT for the new session.
    const upstreamSetCookies =
      (
        upstream.headers as Headers & { getSetCookie?: () => string[] }
      ).getSetCookie?.() ?? [];
    const cookieHeader = buildCookieHeader(upstreamSetCookies);
    const jwt = await fetchJwtFromSession(cookieHeader);
    if (!jwt) {
      logger.error("[auth/invite] sign-in/up succeeded but JWT mint failed");
      // Best-effort revoke the upstream session so it doesn't outlive the
      // failed redemption by 30 days. The browser will hold no cookie since
      // we're returning before forwardSetCookies, but the row would persist.
      await signOutSilently(cookieHeader, "[auth/invite]");
      return errorResponse(
        503,
        "auth_service_unavailable",
        "Authentication service is temporarily unavailable. Please try again in a moment.",
      );
    }

    // Use member object so unused-var lint stays satisfied.
    void member;

    const res = NextResponse.json({ ok: true });
    forwardSetCookies(upstream, res);
    setAccessTokenCookie(res, jwt);
    return res;
  } catch (error) {
    if (error instanceof AuthServiceUnavailableError) {
      return errorResponse(
        503,
        "auth_service_unavailable",
        "Authentication service is temporarily unavailable. Please try again in a moment.",
      );
    }
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to accept invite. Please try again.",
      logTag: "[auth/invite]",
    });
  }
}
