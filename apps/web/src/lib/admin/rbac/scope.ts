import type { AdminRole } from "@thorneai/db";
import { ORG_SCOPED_ROLES } from "./constants";

export function isOrgScoped(role: AdminRole): boolean {
  return ORG_SCOPED_ROLES.has(role);
}

export function canAccessOrganization(
  role: AdminRole,
  organizationId: string,
  assignedOrganizationIds: string[] | ReadonlySet<string>,
): boolean {
  if (!isOrgScoped(role)) return true;
  return Array.isArray(assignedOrganizationIds)
    ? assignedOrganizationIds.includes(organizationId)
    : assignedOrganizationIds.has(organizationId);
}
