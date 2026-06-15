import { NextRequest, NextResponse } from "next/server";

import { PERMISSIONS, requireAdminPermission } from "@/lib/admin/rbac";
import { changeRoleSchema } from "@/lib/admin/admins/schemas";
import { emitAdminAuditEvent } from "@/lib/audit/log";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { sendAdminRoleChangedEmail } from "@/lib/resend";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const context = await requireAdminPermission(PERMISSIONS.ADMIN_CHANGE_ROLE);
    const { id } = await params;

    const body = await req.json().catch(() => ({}));
    const result = changeRoleSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: "Validation failed", details: result.error.flatten() },
        { status: 400 },
      );
    }

    const { role: newRole } = result.data;

    const target = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        adminRole: true,
      },
    });

    if (!target || target.role !== "admin" || !target.adminRole) {
      return NextResponse.json({ error: "Admin not found." }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      // Last-OWNER protection: only check when demoting an OWNER to a non-OWNER role
      if (target.adminRole === "OWNER" && newRole !== "OWNER") {
        const remainingOwnerCount = await tx.user.count({
          where: {
            adminRole: "OWNER",
            status: "ACTIVE",
            role: "admin",
            id: { not: id },
          },
        });
        if (remainingOwnerCount === 0) {
          throw Object.assign(new Error("Cannot remove the last OWNER."), { status: 400 });
        }
      }
      await tx.user.update({
        where: { id },
        data: { adminRole: newRole },
      });
    });

    await emitAdminAuditEvent({
      event: "ADMIN_ROLE_CHANGED",
      organizationId: null,
      actorId: context.adminId,
      targetUserId: id,
      metadata: { oldRole: target.adminRole, newRole },
    });

    void sendAdminRoleChangedEmail({
      to: target.email,
      name: target.name ?? "",
      oldRole: target.adminRole,
      newRole,
    }).catch((error) => {
      logger.error(
        { error: String(error) },
        "[admin/admins/role] failed to send role change email",
      );
    });

    return NextResponse.json({ data: { ok: true } });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to change admin role.",
      logTag: "[admin/admins/role][PATCH]",
    });
  }
}
