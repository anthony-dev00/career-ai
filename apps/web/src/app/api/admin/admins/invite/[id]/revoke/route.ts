import { NextRequest, NextResponse } from "next/server";

import { PERMISSIONS, requireAdminPermission } from "@/lib/admin/rbac";
import { emitAdminAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const context = await requireAdminPermission(PERMISSIONS.ADMIN_REMOVE);
    const { id } = await params;

    // Admin invites live on UserInvite with adminRole set.
    const invite = await prisma.userInvite.findUnique({
      where: { id },
      select: {
        id: true,
        adminRole: true,
        redeemedAt: true,
        revokedAt: true,
      },
    });

    if (!invite || !invite.adminRole) {
      return NextResponse.json({ error: "Invite not found." }, { status: 404 });
    }

    if (invite.redeemedAt) {
      return NextResponse.json(
        { error: "This invite has already been redeemed." },
        { status: 409 },
      );
    }

    if (invite.revokedAt) {
      return NextResponse.json({ data: { ok: true }, noop: true });
    }

    await prisma.userInvite.update({
      where: { id },
      data: {
        revokedAt: new Date(),
        revokedByUserId: context.adminId,
      },
    });
    await emitAdminAuditEvent({
      event: "ADMIN_INVITE_REVOKED",
      organizationId: null,
      actorId: context.adminId,
      metadata: { inviteId: id },
    });

    return NextResponse.json({ data: { ok: true } });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to revoke admin invite.",
      logTag: "[admin/admins/invite/revoke]",
    });
  }
}
