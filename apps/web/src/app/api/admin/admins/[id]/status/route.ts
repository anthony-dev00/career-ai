import { NextRequest, NextResponse } from "next/server";

import { PERMISSIONS, requireAdminPermission } from "@/lib/admin/rbac";
import { changeStatusSchema } from "@/lib/admin/admins/schemas";
import { emitAdminAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const context = await requireAdminPermission(PERMISSIONS.ADMIN_CHANGE_ROLE);
    const { id } = await params;

    const body = await req.json().catch(() => ({}));
    const result = changeStatusSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: "Validation failed", details: result.error.flatten() },
        { status: 400 },
      );
    }

    const { status: newStatus } = result.data;
    // AdminStatus is the API-facing enum (ACTIVE/DEACTIVATED) but the
    // underlying column is UserStatus (ACTIVE/DECOMMISSIONED). Translate
    // at the boundary.
    const newUserStatus = newStatus === "ACTIVE" ? "ACTIVE" : "DECOMMISSIONED";

    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true, adminRole: true, status: true },
    });

    if (!target || target.role !== "admin" || !target.adminRole) {
      return NextResponse.json({ error: "Admin not found." }, { status: 404 });
    }
    const oldStatus = target.status === "ACTIVE" ? "ACTIVE" : "DEACTIVATED";

    if (newStatus === "DEACTIVATED" && id === context.adminId) {
      return NextResponse.json(
        { error: "Cannot deactivate yourself." },
        { status: 400 },
      );
    }

    await prisma.$transaction(async (tx) => {
      if (newStatus === "DEACTIVATED" && target.adminRole === "OWNER") {
        const remainingActiveOwnerCount = await tx.user.count({
          where: {
            adminRole: "OWNER",
            status: "ACTIVE",
            role: "admin",
            id: { not: id },
          },
        });
        if (remainingActiveOwnerCount === 0) {
          throw Object.assign(new Error("Cannot deactivate the last active OWNER."), {
            status: 400,
          });
        }
      }
      await tx.user.update({
        where: { id },
        data: { status: newUserStatus },
      });
    });

    await emitAdminAuditEvent({
      event: "ADMIN_STATUS_CHANGED",
      organizationId: null,
      actorId: context.adminId,
      targetUserId: id,
      metadata: { oldStatus, newStatus },
    });

    return NextResponse.json({ data: { ok: true } });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to change admin status.",
      logTag: "[admin/admins/status][PATCH]",
    });
  }
}
