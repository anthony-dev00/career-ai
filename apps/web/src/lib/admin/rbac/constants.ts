import type { AdminRole } from "@thorneai/db";

// Subjects — the "what" being acted upon
export const RBAC_SUBJECTS = {
  ADMIN: "admin",
  ORG: "org",
  STUDENT: "student",
  USERS: "users",
  POOL: "pool",
  CURRICULUM: "curriculum",
  SIMULATION: "simulation",
  DASHBOARD: "dashboard",
  AUDIT: "audit",
  SSO: "sso",
} as const;

// Actions — the "how" it's being acted upon
export const RBAC_ACTIONS = {
  INVITE: "invite",
  REMOVE: "remove",
  CHANGE_ROLE: "change_role",
  ASSIGN_ADMIN: "assign_admin",
  CREATE: "create",
  EDIT: "edit",
  DELETE: "delete",
  VIEW: "view",
  REVOKE_INVITE: "revoke_invite",
  SUSPEND: "suspend",
  DECOMMISSION: "decommission",
  BULK_ACTION: "bulk_action",
  TOPUP: "topup",
  SET_CAP: "set_cap",
  SET_RATE_LIMITS: "set_rate_limits",
  MANAGE: "manage",
  MANAGE_SESSIONS: "manage_sessions",
  PUBLISH: "publish",
  GLOBAL: "global",
} as const;

// Composed permissions — subject.action
export const PERMISSIONS = {
  ADMIN_VIEW: `${RBAC_SUBJECTS.ADMIN}.${RBAC_ACTIONS.VIEW}`,
  ADMIN_INVITE: `${RBAC_SUBJECTS.ADMIN}.${RBAC_ACTIONS.INVITE}`,
  ADMIN_REMOVE: `${RBAC_SUBJECTS.ADMIN}.${RBAC_ACTIONS.REMOVE}`,
  ADMIN_CHANGE_ROLE: `${RBAC_SUBJECTS.ADMIN}.${RBAC_ACTIONS.CHANGE_ROLE}`,
  ORG_ASSIGN_ADMIN: `${RBAC_SUBJECTS.ORG}.${RBAC_ACTIONS.ASSIGN_ADMIN}`,
  AUDIT_VIEW: `${RBAC_SUBJECTS.AUDIT}.${RBAC_ACTIONS.VIEW}`,
  // Highest-trust read: lets a Thorne staff member view a tenant org's
  // INTERNAL audit feed (the org-internal OrganizationAuditLog rows, not
  // the platform-staff AdminAuditLog). Granted only to OWNER — the same
  // blast-radius tier as ORG_DELETE. Every successful read self-audits
  // (writes ORG_AUDIT_VIEWED to AdminAuditLog and cross-posts
  // ORG_AUDIT_VIEWED_BY_PLATFORM to the org's feed under one
  // correlationId). See `/api/admin/organizations/[id]/audit`.
  AUDIT_VIEW_ORG_INTERNAL: `${RBAC_SUBJECTS.AUDIT}.view-org-internal`,
  ORG_CREATE: `${RBAC_SUBJECTS.ORG}.${RBAC_ACTIONS.CREATE}`,
  ORG_EDIT: `${RBAC_SUBJECTS.ORG}.${RBAC_ACTIONS.EDIT}`,
  ORG_DELETE: `${RBAC_SUBJECTS.ORG}.${RBAC_ACTIONS.DELETE}`,
  ORG_VIEW: `${RBAC_SUBJECTS.ORG}.${RBAC_ACTIONS.VIEW}`,
  // STUDENT_VIEW remains for read-only support oversight; the mutation
  // permissions (invite / revoke / suspend / decommission / bulk action)
  // were removed when end-user management moved to the org-admin gate.
  STUDENT_VIEW: `${RBAC_SUBJECTS.STUDENT}.${RBAC_ACTIONS.VIEW}`,
  POOL_VIEW: `${RBAC_SUBJECTS.POOL}.${RBAC_ACTIONS.VIEW}`,
  POOL_CREATE: `${RBAC_SUBJECTS.POOL}.${RBAC_ACTIONS.CREATE}`,
  POOL_TOPUP: `${RBAC_SUBJECTS.POOL}.${RBAC_ACTIONS.TOPUP}`,
  POOL_SET_CAP: `${RBAC_SUBJECTS.POOL}.${RBAC_ACTIONS.SET_CAP}`,
  POOL_SET_RATE_LIMITS: `${RBAC_SUBJECTS.POOL}.${RBAC_ACTIONS.SET_RATE_LIMITS}`,
  CURRICULUM_VIEW: `${RBAC_SUBJECTS.CURRICULUM}.${RBAC_ACTIONS.VIEW}`,
  CURRICULUM_MANAGE: `${RBAC_SUBJECTS.CURRICULUM}.${RBAC_ACTIONS.MANAGE}`,
  CURRICULUM_PUBLISH: `${RBAC_SUBJECTS.CURRICULUM}.${RBAC_ACTIONS.PUBLISH}`,
  SIMULATION_VIEW: `${RBAC_SUBJECTS.SIMULATION}.${RBAC_ACTIONS.VIEW}`,
  SIMULATION_MANAGE: `${RBAC_SUBJECTS.SIMULATION}.${RBAC_ACTIONS.MANAGE}`,
  DASHBOARD_GLOBAL: `${RBAC_SUBJECTS.DASHBOARD}.${RBAC_ACTIONS.GLOBAL}`,
  DASHBOARD_ORG: `${RBAC_SUBJECTS.DASHBOARD}.${RBAC_ACTIONS.VIEW}`,
  SSO_MANAGE: `${RBAC_SUBJECTS.SSO}.${RBAC_ACTIONS.MANAGE}`,
  USERS_MANAGE_SESSIONS: `${RBAC_SUBJECTS.USERS}.${RBAC_ACTIONS.MANAGE_SESSIONS}`,
} as const;

// Roles that are scoped to specific organizations
export const ORG_SCOPED_ROLES: ReadonlySet<AdminRole> = new Set([
  "ACCOUNT_MANAGER",
  "SUPPORT",
]);
