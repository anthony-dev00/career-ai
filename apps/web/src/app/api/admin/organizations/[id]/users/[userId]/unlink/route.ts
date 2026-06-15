import { NextResponse } from "next/server";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; userId: string }> },
) {
  try {
    // Extract params BEFORE the permission check so we can scope
    // the guard to this specific organization.
    const { id: organizationId, userId } = await params;
    const context = await requireAdminPermission(
      PERMISSIONS.ORG_EDIT,
      organizationId,
    );

    await prisma.$transaction(async (tx) => {
      await tx.organizationMember.deleteMany({
        where: { organizationId, userId },
      });
      await tx.user.updateMany({
        where: { id: userId, activeOrganizationId: organizationId },
        data: { activeOrganizationId: null },
      });
    });

    await emitAuditEvent({
      event: "MEMBER_REMOVED",
      organizationId,
      actorId: context.adminId,
      targetUserId: userId,
      metadata: { source: "admin_unlink" },
      crossPostToAdmin: true,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to unlink user.",
      logTag: "[admin/organizations][users][unlink]",
    });
  }
}
