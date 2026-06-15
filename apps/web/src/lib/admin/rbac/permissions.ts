import type { AdminRole } from "@thorneai/db";
import { PERMISSIONS } from "./constants";
import type { AdminPermission } from "./types";

const ALL_PERMISSIONS = Object.values(PERMISSIONS);

export const PERMISSION_MATRIX: Readonly<
  Record<AdminRole, ReadonlySet<AdminPermission>>
> = {
  OWNER: new Set(ALL_PERMISSIONS),
  ADMIN: new Set([
    PERMISSIONS.ADMIN_VIEW,
    PERMISSIONS.ORG_ASSIGN_ADMIN,
    PERMISSIONS.AUDIT_VIEW,
    PERMISSIONS.ORG_CREATE,
    PERMISSIONS.ORG_EDIT,
    PERMISSIONS.ORG_VIEW,
    // STUDENT_VIEW remains for support oversight; STUDENT_INVITE /
    // STUDENT_REVOKE_INVITE / STUDENT_SUSPEND / STUDENT_DECOMMISSION /
    // STUDENT_BULK_ACTION removed — those mutations live at the org-admin
    // gate (requireOrgAdmin). Workspace admins no longer manage end users.
    // FERPA: workspace admins observe; org admins act.
    PERMISSIONS.STUDENT_VIEW,
    PERMISSIONS.POOL_VIEW,
    PERMISSIONS.POOL_CREATE,
    PERMISSIONS.POOL_TOPUP,
    PERMISSIONS.POOL_SET_CAP,
    PERMISSIONS.POOL_SET_RATE_LIMITS,
    PERMISSIONS.CURRICULUM_VIEW,
    PERMISSIONS.CURRICULUM_MANAGE,
    PERMISSIONS.CURRICULUM_PUBLISH,
    PERMISSIONS.SIMULATION_VIEW,
    PERMISSIONS.SIMULATION_MANAGE,
    PERMISSIONS.DASHBOARD_GLOBAL,
    PERMISSIONS.DASHBOARD_ORG,
    // SSO management lives at the org-admin gate (requireOrgAdmin); workspace
    // admins do not manage org SSO config, certificates, role mappings, or
    // domains. The remaining workspace-admin SSO routes (break-glass, audit)
    // require OWNER (which has the full ALL_PERMISSIONS set including
    // SSO_MANAGE for the break-glass support tool).
    PERMISSIONS.USERS_MANAGE_SESSIONS,
  ]),
  CONTENT_MANAGER: new Set([
    PERMISSIONS.CURRICULUM_VIEW,
    PERMISSIONS.CURRICULUM_MANAGE,
    PERMISSIONS.SIMULATION_VIEW,
    PERMISSIONS.SIMULATION_MANAGE,
  ]),
  ACCOUNT_MANAGER: new Set([
    PERMISSIONS.AUDIT_VIEW,
    PERMISSIONS.ORG_EDIT,
    PERMISSIONS.ORG_VIEW,
    // ACCOUNT_MANAGER observes students for support/billing context but
    // cannot directly INVITE / REVOKE / SUSPEND / DECOMMISSION /
    // BULK_ACTION on them. FERPA-driven: every student-mutation must run
    // through the customer's own org-admin (requireOrgAdmin), not Thorne
    // staff. Removed in this branch by deliberate policy choice.
    PERMISSIONS.STUDENT_VIEW,
    PERMISSIONS.POOL_VIEW,
    PERMISSIONS.POOL_CREATE,
    PERMISSIONS.POOL_TOPUP,
    PERMISSIONS.POOL_SET_CAP,
    PERMISSIONS.DASHBOARD_ORG,
  ]),
  SUPPORT: new Set([
    PERMISSIONS.AUDIT_VIEW,
    PERMISSIONS.ORG_VIEW,
    PERMISSIONS.STUDENT_VIEW,
    PERMISSIONS.POOL_VIEW,
    PERMISSIONS.DASHBOARD_ORG,
  ]),
};

export function hasPermission(
  role: AdminRole,
  permission: AdminPermission,
): boolean {
  return PERMISSION_MATRIX[role].has(permission);
}
