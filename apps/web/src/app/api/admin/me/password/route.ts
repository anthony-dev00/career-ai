import { NextRequest, NextResponse } from "next/server";

import { requireAdminContext } from "@/lib/admin/rbac";
import { changePasswordSchema } from "@/lib/admin/admins/schemas";
import { clearAuthCookies } from "@/lib/auth";
import { AuthServiceUnavailableError } from "@/lib/auth/auth-service";
import {
  buildBetterAuthProxyHeaders,
  forwardSetCookies,
  getAuthAppUrl,
} from "@/lib/auth/better-auth-proxy";
import { emitAdminAuditEvent } from "@/lib/audit/log";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";

// Admin password changes route through better-auth's
// `/api/auth/change-password` endpoint. better-auth owns the credential row
// (`Account.password`) and its own hashing format.
//
// We forward the existing better-auth session cookie so better-auth can
// authenticate the change request. On success we clear the apps/web admin
// cookie so the user is forced to re-authenticate — callers expect a
// sign-out side effect.

const BETTER_AUTH_SESSION_COOKIE_NAMES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
] as const;

function clearBetterAuthSessionCookies(response: NextResponse): void {
  for (const name of BETTER_AUTH_SESSION_COOKIE_NAMES) {
    response.cookies.delete({ name, path: "/" });
  }
}

export async function POST(req: NextRequest) {
  try {
    const adminContext = await requireAdminContext();
    const body = await req.json().catch(() => ({}));
    const result = changePasswordSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: "Validation failed", details: result.error.flatten() },
        { status: 400 },
      );
    }
    const { currentPassword, newPassword } = result.data;

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { error: "New password must be different from current password." },
        { status: 400 },
      );
    }

    const cookieHeader = req.headers.get("cookie") ?? "";
    const authUrl = getAuthAppUrl();

    let upstream: Response;
    try {
      upstream = await fetch(`${authUrl}/api/auth/change-password`, {
        method: "POST",
        headers: buildBetterAuthProxyHeaders(req, {
          "content-type": "application/json",
          cookie: cookieHeader,
        }),
        body: JSON.stringify({
          currentPassword,
          newPassword,
          // Force a re-login on password change.
          revokeOtherSessions: true,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      logger.error({ err }, "[admin/me/password] better-auth network error");
      throw new AuthServiceUnavailableError();
    }

    if (!upstream.ok) {
      // 400 is better-auth's "current password incorrect" envelope.
      const text = await upstream.text();
      let message = "Failed to change password.";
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

    // Audit the password change.
    await emitAdminAuditEvent({
      event: "ADMIN_PASSWORD_CHANGED",
      organizationId: null,
      actorId: adminContext.adminId,
      targetUserId: adminContext.adminId,
      metadata: { action: "password_change" },
    });

    let signOutResponse: Response | null = null;
    try {
      signOutResponse = await fetch(`${authUrl}/api/auth/sign-out`, {
        method: "POST",
        headers: buildBetterAuthProxyHeaders(req, {
          "content-type": "application/json",
          cookie: cookieHeader,
        }),
        signal: AbortSignal.timeout(5_000),
      });
    } catch (err) {
      logger.warn(
        { err },
        "[admin/me/password] sign-out after password change failed",
      );
    }

    await clearAuthCookies("admin");
    const res = NextResponse.json({ data: { ok: true } });
    if (signOutResponse) forwardSetCookies(signOutResponse, res);
    clearBetterAuthSessionCookies(res);
    return res;
  } catch (error) {
    if (error instanceof AuthServiceUnavailableError) {
      return NextResponse.json(
        { error: "Authentication service unavailable. Please try again." },
        { status: 503 },
      );
    }
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to change password.",
      logTag: "[admin/me/password][POST]",
    });
  }
}
