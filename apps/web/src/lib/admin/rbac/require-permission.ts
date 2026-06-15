import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

import { hasPermission } from "./permissions";
import { canAccessOrganization } from "./scope";
import type { AdminPermission, AdminRbacContext } from "./types";

function throwForbidden(permission: AdminPermission): never {
  throw Object.assign(new Error("FORBIDDEN"), {
    status: 403,
    requiredPermission: permission,
  });
}

async function fetchAdminContext(): Promise<AdminRbacContext> {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    throw Object.assign(new Error("UNAUTHORIZED"), { status: 401 });
  }

  // Admin state lives on the unified User table — `role="admin"` is the
  // admin marker (set by better-auth's admin plugin), `adminRole` is the
  // fine-grained sub-taxonomy (OWNER/ADMIN/CONTENT_MANAGER/...). Scope is
  // tracked via `AdminOrganizationAssignment`, keyed by `userId`.
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      role: true,
      adminRole: true,
      status: true,
      organizationAssignments: {
        select: { organizationId: true },
      },
    },
  });

  if (
    !user ||
    user.role !== "admin" ||
    !user.adminRole ||
    user.status !== "ACTIVE"
  ) {
    throw Object.assign(new Error("UNAUTHORIZED"), { status: 401 });
  }

  return {
    adminId: user.id,
    role: user.adminRole,
    assignedOrganizationIds: user.organizationAssignments.map(
      (a) => a.organizationId,
    ),
  };
}

export async function requireAdminPermission(
  permission: AdminPermission,
  organizationId?: string,
): Promise<AdminRbacContext> {
  const context = await fetchAdminContext();

  if (!hasPermission(context.role, permission)) {
    throwForbidden(permission);
  }

  if (organizationId !== undefined) {
    const normalizedOrganizationId =
      typeof organizationId === "string" ? organizationId.trim() : "";

    if (normalizedOrganizationId.length === 0) {
      throwForbidden(permission);
    }

    if (
      !canAccessOrganization(
        context.role,
        normalizedOrganizationId,
        context.assignedOrganizationIds,
      )
    ) {
      throwForbidden(permission);
    }
  }

  return context;
}

export async function requireAdminContext(): Promise<AdminRbacContext> {
  return fetchAdminContext();
}
