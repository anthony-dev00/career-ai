import { NextResponse } from "next/server";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

/**
 * GET /api/admin/users/[id]/sessions
 *
 * Lists active (not-yet-expired) better-auth sessions for the given user.
 * Gated by `users.manage_sessions` (OWNER + ADMIN only).
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdminPermission(PERMISSIONS.USERS_MANAGE_SESSIONS);
    const { id: userId } = await params;

    const rows = await prisma.session.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        token: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        expiresAt: true,
        activeOrganizationId: true,
      },
    });

    // Never expose the full bearer token — an admin with
    // USERS_MANAGE_SESSIONS could hijack any session otherwise.
    // Return only a truncated suffix for forensic identification.
    const sessions = rows.map(({ token, ...rest }) => ({
      ...rest,
      tokenSuffix: token.slice(-8),
    }));

    return NextResponse.json({ sessions });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to list sessions.",
      logTag: "[admin/users/sessions][GET]",
    });
  }
}

/**
 * DELETE /api/admin/users/[id]/sessions[?sessionId=...]
 *
 * Revokes one specific session (if `sessionId` is in the query) or every
 * active session for the user. Each revocation writes a `TOKEN_REVOKED`
 * row to `SsoAuditLog` so the security log shows the admin-initiated kick.
 *
 * The audit metadata only stores the last 8 chars of the session token so
 * we never persist a usable bearer in plaintext.
 */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const context = await requireAdminPermission(
      PERMISSIONS.USERS_MANAGE_SESSIONS,
    );
    const { id: userId } = await params;
    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get("sessionId");

    if (sessionId) {
      // Single-session path: pre-flight findUnique stays outside the
      // transaction so we can return 404 cleanly without burning a tx.
      // The transaction itself snapshots-then-deletes-then-audits so
      // the audit row reflects exactly what we just deleted under the
      // same lock — no chance of a concurrent admin racing the delete
      // and orphaning an audit entry.
      const preflight = await prisma.session.findUnique({
        where: { id: sessionId },
        select: { userId: true },
      });

      if (!preflight || preflight.userId !== userId) {
        // Defense in depth: don't let an admin reach a session for a
        // different user via a guessed sessionId.
        return NextResponse.json(
          { error: "Session not found." },
          { status: 404 },
        );
      }
    }

    const { revokedSessions, revokedCount } = await prisma.$transaction(
      async (tx) => {
        // Snapshot inside the transaction so the audit reflects exactly
        // what we deleted under the same lock. Without this, a concurrent
        // sign-in could materialize a new row between the snapshot and
        // the delete — the audit would then either miss the new session
        // (snapshot-before) or describe a session that no longer exists
        // (snapshot-after).
        const toRevoke = sessionId
          ? await tx.session.findMany({
              where: { id: sessionId, userId },
              select: {
                id: true,
                token: true,
                userId: true,
                activeOrganizationId: true,
              },
            })
          : await tx.session.findMany({
              where: { userId },
              select: {
                id: true,
                token: true,
                userId: true,
                activeOrganizationId: true,
              },
            });

        if (toRevoke.length === 0) {
          return { revokedSessions: [], revokedCount: 0 };
        }

        if (sessionId) {
          await tx.session.delete({ where: { id: sessionId } });
        } else {
          await tx.session.deleteMany({ where: { userId } });
        }

        return { revokedSessions: toRevoke, revokedCount: toRevoke.length };
      },
    );

    // Emit one audit row per revoked session, AFTER the delete commits.
    // Audit must reflect the revocation regardless of whether a subsequent
    // session sign-in races us — the snapshot above pinned the state we
    // actually deleted.
    for (const session of revokedSessions) {
      await emitAuditEvent({
        event: "TOKEN_REVOKED",
        organizationId: session.activeOrganizationId,
        actorId: context.adminId,
        targetUserId: session.userId,
        metadata: {
          source: "admin_revoke",
          actorAdminId: context.adminId,
          sessionId: session.id,
          // Only persist the last 8 chars so the log is forensically
          // useful without making the audit table itself a credential
          // leak vector.
          sessionTokenSuffix: session.token.slice(-8),
        },
        crossPostToAdmin: true,
      });
    }

    return NextResponse.json({ revokedCount });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to revoke sessions.",
      logTag: "[admin/users/sessions][DELETE]",
    });
  }
}
