import { cache } from "react";
import { getSessionFromCookies, type AuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PERMISSION_MATRIX } from "./permissions";
import type { AdminPermission } from "./types";
import type { AdminRole } from "@thorneai/db";

export interface AdminPermissionsResult {
  role: AdminRole;
  permissions: AdminPermission[];
  assignedOrganizationIds: string[];
}

// Admin RBAC state lives on the unified User table. Wrapped in React cache()
// so layout + child page calls within the same request dedupe to one query.
const fetchAdminUserRecord = cache(async (userId: string) => {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      role: true,
      adminRole: true,
      status: true,
      organizationAssignments: {
        select: { organizationId: true },
      },
    },
  });
});

export async function getAdminPermissions(
  prefetchedSession?: AuthSession | null,
): Promise<AdminPermissionsResult | null> {
  const session = prefetchedSession !== undefined
    ? prefetchedSession
    : await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) return null;

  const user = await fetchAdminUserRecord(session.user.id);

  if (
    !user ||
    user.role !== "admin" ||
    !user.adminRole ||
    user.status !== "ACTIVE"
  ) {
    return null;
  }

  return {
    role: user.adminRole,
    permissions: Array.from(PERMISSION_MATRIX[user.adminRole]) as AdminPermission[],
    assignedOrganizationIds: user.organizationAssignments.map((a) => a.organizationId),
  };
}
