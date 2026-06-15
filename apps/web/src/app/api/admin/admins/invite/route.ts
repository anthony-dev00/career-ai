import { NextRequest, NextResponse } from "next/server";

import { PERMISSIONS, requireAdminPermission } from "@/lib/admin/rbac";
import { inviteAdminSchema } from "@/lib/admin/admins/schemas";
import { emitAdminAuditEvent } from "@/lib/audit/log";
import { generateInviteToken } from "@/lib/crypto";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { sendAdminInviteEmail } from "@/lib/resend";
import { apiErrorResponse } from "@/lib/server/api-errors";

// Admin invites are unified onto UserInvite. The `adminRole` column
// distinguishes admin invites from regular org invites — present means
// "redeeming this invite promotes the user to role='admin' with the given
// AdminRole sub-taxonomy". `organizationId` is nullable on UserInvite to
// accommodate admin invites that are not bound to a specific organization.

export async function POST(req: NextRequest) {
  try {
    const context = await requireAdminPermission(PERMISSIONS.ADMIN_INVITE);

    const body = await req.json().catch(() => ({}));
    const result = inviteAdminSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: "Validation failed", details: result.error.flatten() },
        { status: 400 },
      );
    }

    const { email, name, role, resend } = result.data;
    const expiresAt = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);
    const token = generateInviteToken();

    const { invite, shouldSendEmail, resent } = await prisma.$transaction(
      async (tx) => {
        const existing = await tx.userInvite.findFirst({
          where: {
            email: email.toLowerCase(),
            adminRole: { not: null },
            revokedAt: null,
            redeemedAt: null,
            expiresAt: { gt: new Date() },
          },
        });

        if (existing && !resend) {
          return { invite: existing, shouldSendEmail: false, resent: false };
        }

        if (existing) {
          const updated = await tx.userInvite.update({
            where: { id: existing.id },
            data: {
              name,
              adminRole: role,
              token,
              expiresAt,
              redeemedAt: null,
              createdByUserId: context.adminId,
            },
          });
          return { invite: updated, shouldSendEmail: true, resent: true };
        }

        const created = await tx.userInvite.create({
          data: {
            email: email.toLowerCase(),
            name,
            adminRole: role,
            // Admin invites are not org-scoped; organizationId stays null.
            token,
            expiresAt,
            createdByUserId: context.adminId,
          },
        });
        return { invite: created, shouldSendEmail: true, resent: false };
      },
    );

    if (shouldSendEmail) {
      await emitAdminAuditEvent({
        event: "ADMIN_INVITE_CREATED",
        organizationId: null,
        actorId: context.adminId,
        metadata: {
          inviteId: invite.id,
          email,
          name,
          role: String(role),
          ...(resent ? { resent: true } : {}),
        },
      });

      const baseUrl =
        process.env.NEXT_PUBLIC_APP_URL ??
        process.env.APP_URL ??
        "http://localhost:3000";
      const inviteUrl = `${baseUrl}/admin/invite/${invite.token}`;

      void sendAdminInviteEmail({
        to: invite.email,
        name: invite.name,
        // Non-null asserted: every invite returned from this transaction has
        // an adminRole (we filter on `adminRole: { not: null }` and write it
        // on create/update).
        role: invite.adminRole!,
        inviteUrl,
        expiresAt,
      }).catch((error) => {
        logger.error(
          { error: String(error) },
          "[admin/admins/invite] failed to send invite email",
        );
      });
    }

    return NextResponse.json({
      data: {
        id: invite.id,
        email: invite.email,
        name: invite.name,
        role: invite.adminRole,
        expiresAt: invite.expiresAt,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to create admin invite.",
      logTag: "[admin/admins/invite]",
    });
  }
}
