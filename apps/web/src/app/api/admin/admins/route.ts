import { NextRequest, NextResponse } from "next/server";

import { PERMISSIONS, requireAdminPermission } from "@/lib/admin/rbac";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(_req: NextRequest) {
  try {
    await requireAdminPermission(PERMISSIONS.ADMIN_CHANGE_ROLE);

    // Admins live on the unified User table, distinguished by `role="admin"`.
    // The fine-grained taxonomy (OWNER/ADMIN/...) lives on `adminRole`;
    // status is `users.status` (ACTIVE/DECOMMISSIONED).
    const admins = await prisma.user.findMany({
      where: { role: "admin", adminRole: { not: null } },
      select: {
        id: true,
        name: true,
        email: true,
        adminRole: true,
        status: true,
        createdAt: true,
        _count: { select: { organizationAssignments: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({
      data: admins.map((a) => ({
        id: a.id,
        name: a.name,
        email: a.email,
        // Non-null asserted by the `adminRole: { not: null }` filter above.
        role: a.adminRole!,
        // Translate the unified UserStatus back to the AdminStatus contract
        // the admin UI reads.
        status: a.status === "ACTIVE" ? "ACTIVE" : "DEACTIVATED",
        assignedOrgCount: a._count.organizationAssignments,
        createdAt: a.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to list admins.",
      logTag: "[admin/admins][GET]",
    });
  }
}
