import type { Prisma } from "@thorneai/db";
import { NextResponse } from "next/server";

import { canAccessOrganization, isOrgScoped, PERMISSIONS, requireAdminPermission } from "@/lib/admin/rbac";
import { auditLogQuerySchema } from "@/lib/admin/audit/schemas";
import { resolveAuditLogLabels } from "@/lib/admin/audit/entity-labels";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(request: Request) {
  try {
    const context = await requireAdminPermission(PERMISSIONS.AUDIT_VIEW);

    const url = new URL(request.url);
    const parsed = auditLogQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
      adminId: url.searchParams.get("adminId") ?? undefined,
      action: url.searchParams.get("action") ?? undefined,
      organizationId: url.searchParams.get("organizationId") ?? undefined,
      startDate: url.searchParams.get("startDate") ?? undefined,
      endDate: url.searchParams.get("endDate") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid query params." }, { status: 400 });
    }

    const { page, pageSize, adminId, action, organizationId, startDate, endDate } = parsed.data;

    const where: Prisma.AdminAuditLogWhereInput = {};

    if (isOrgScoped(context.role)) {
      if (organizationId && !canAccessOrganization(context.role, organizationId, context.assignedOrganizationIds)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const scopedOrgIds = organizationId ? [organizationId] : context.assignedOrganizationIds;
      where.organizationId = { in: scopedOrgIds };
    } else if (organizationId) {
      where.organizationId = organizationId;
    }

    if (adminId) where.adminId = adminId;
    if (action) where.action = action;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) (where.createdAt as Prisma.DateTimeFilter).gte = new Date(startDate);
      if (endDate) (where.createdAt as Prisma.DateTimeFilter).lte = new Date(endDate);
    }

    const [logs, total] = await prisma.$transaction([
      prisma.adminAuditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          adminId: true,
          organizationId: true,
          action: true,
          target: true,
          details: true,
          createdAt: true,
          // Phase 5: humanized columns frozen at write time so the
          // /admin audit UI never has to second-pass for actor names.
          actorName: true,
          actorEmail: true,
          targetUserId: true,
          targetUserName: true,
          targetUserEmail: true,
          actionLabel: true,
          summary: true,
          correlationId: true,
          organizationName: true,
        },
      }),
      prisma.adminAuditLog.count({ where }),
    ]);

    const enriched = await resolveAuditLogLabels(
      logs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
        details: l.details as Record<string, unknown> | null,
      }))
    );

    return NextResponse.json({
      data: enriched,
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to fetch audit logs.",
      logTag: "[admin/audit-logs][GET]",
    });
  }
}
