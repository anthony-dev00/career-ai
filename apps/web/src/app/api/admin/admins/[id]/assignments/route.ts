import { NextRequest, NextResponse } from "next/server";

import { PERMISSIONS, requireAdminPermission } from "@/lib/admin/rbac";
import { updateAssignmentsSchema } from "@/lib/admin/admins/schemas";
import { emitAdminAuditEvent } from "@/lib/audit/log";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { sendAdminAssignmentChangedEmail } from "@/lib/resend";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdminPermission(PERMISSIONS.ORG_ASSIGN_ADMIN);
    const { id } = await params;

    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true, adminRole: true },
    });

    if (!target || target.role !== "admin" || !target.adminRole) {
      return NextResponse.json({ error: "Admin not found." }, { status: 404 });
    }

    const assignments = await prisma.adminOrganizationAssignment.findMany({
      where: { userId: id },
      select: {
        organizationId: true,
        assignedAt: true,
        organization: { select: { name: true } },
      },
    });

    return NextResponse.json({
      data: assignments.map((a) => ({
        organizationId: a.organizationId,
        name: a.organization.name,
        assignedAt: a.assignedAt.toISOString(),
      })),
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to load assignments.",
      logTag: "[admin/admins/assignments][GET]",
    });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const context = await requireAdminPermission(PERMISSIONS.ORG_ASSIGN_ADMIN);
    const { id } = await params;

    const body = await req.json().catch(() => ({}));
    const result = updateAssignmentsSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: "Validation failed", details: result.error.flatten() },
        { status: 400 },
      );
    }

    const { organizationIds } = result.data;
    const uniqueOrgIds = [...new Set(organizationIds)];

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

    if (uniqueOrgIds.length > 0) {
      const existingOrgs = await prisma.organization.count({
        where: { id: { in: uniqueOrgIds } },
      });
      if (existingOrgs !== uniqueOrgIds.length) {
        return NextResponse.json(
          { error: "One or more organization IDs are invalid." },
          { status: 400 },
        );
      }
    }

    const organizationNames = await prisma.$transaction(async (tx) => {
      await tx.adminOrganizationAssignment.deleteMany({ where: { userId: id } });
      await tx.adminOrganizationAssignment.createMany({
        data: uniqueOrgIds.map((orgId) => ({
          userId: id,
          organizationId: orgId,
          assignedByUserId: context.adminId,
        })),
      });
      const updatedAssignments = await tx.adminOrganizationAssignment.findMany({
        where: { userId: id },
        select: { organization: { select: { name: true } } },
      });
      return updatedAssignments.map((a) => a.organization.name);
    });

    await emitAdminAuditEvent({
      event: "ADMIN_STATUS_CHANGED",
      organizationId: null,
      actorId: context.adminId,
      targetUserId: id,
      metadata: {
        action: "assignments_updated",
        organizationIds: uniqueOrgIds,
      },
    });

    void sendAdminAssignmentChangedEmail({
      to: target.email,
      name: target.name ?? "",
      organizationNames,
    }).catch((error) => {
      logger.error(
        { error: String(error) },
        "[admin/admins/assignments] failed to send assignment email",
      );
    });

    return NextResponse.json({ data: { ok: true } });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to update assignments.",
      logTag: "[admin/admins/assignments][PUT]",
    });
  }
}
