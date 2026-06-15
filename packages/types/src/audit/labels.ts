import type { AuditEvent } from "./events";
import type { AuditSummaryContext } from "./context";

export type AuditCategory =
  | "auth"
  | "member"
  | "sso"
  | "class"
  | "tenant"
  | "admin"
  | "curriculum"
  | "scim"
  | "system";
export type AuditSeverity = "info" | "warning" | "critical";

export interface AuditActionMeta {
  label: string;
  category: AuditCategory;
  severity: AuditSeverity;
  summary: (ctx: AuditSummaryContext) => string;
}

const who = (c: AuditSummaryContext): string =>
  c.actorName ??
  c.actorEmail ??
  (c.metadata?.email as string | undefined) ??
  "Unknown actor";
const target = (c: AuditSummaryContext): string =>
  c.targetUserName ?? c.targetUserEmail ?? "(unknown user)";
const org = (c: AuditSummaryContext): string =>
  c.organizationName ?? "their organization";

export const AUDIT_ACTION_META: Record<AuditEvent, AuditActionMeta> = {
  // Auth
  AUTH_LOGIN_SUCCESS: {
    label: "Signed in",
    category: "auth",
    severity: "info",
    summary: (c) => `${who(c)} signed in to ${org(c)}`,
  },
  AUTH_LOGIN_FAILED: {
    label: "Sign-in failed",
    category: "auth",
    severity: "warning",
    summary: (c) => `Failed sign-in for ${who(c)}`,
  },
  AUTH_LOGOUT_SUCCESS: {
    label: "Signed out",
    category: "auth",
    severity: "info",
    summary: (c) => `${who(c)} signed out`,
  },
  AUTH_SIGNUP_SUCCESS: {
    label: "Created account",
    category: "auth",
    severity: "info",
    summary: (c) => `${who(c)} created an account`,
  },
  AUTH_REFRESH_SUCCESS: {
    label: "Token refreshed",
    category: "auth",
    severity: "info",
    summary: (c) => `${who(c)} refreshed their session`,
  },
  AUTH_REFRESH_FAILED: {
    label: "Token refresh failed",
    category: "auth",
    severity: "warning",
    summary: (c) => `Refresh failed for ${who(c)}`,
  },
  AUTH_PASSWORD_RESET_REQUESTED: {
    label: "Requested password reset",
    category: "auth",
    severity: "info",
    summary: (c) => `${who(c)} requested a password reset`,
  },
  AUTH_PASSWORD_RESET_COMPLETED: {
    label: "Reset password",
    category: "auth",
    severity: "warning",
    summary: (c) => `${who(c)} completed a password reset`,
  },
  AUTH_PASSWORD_RESET_SSO_BLOCKED: {
    label: "Reset blocked (SSO-managed)",
    category: "auth",
    severity: "warning",
    summary: (c) =>
      `Password reset blocked for ${who(c)} — account is SSO-managed`,
  },
  EMAIL_VERIFIED: {
    label: "Verified email",
    category: "auth",
    severity: "info",
    summary: (c) => `${who(c)} verified their email`,
  },
  REFRESH_TOKEN_ROTATED: {
    label: "Refresh token rotated",
    category: "auth",
    severity: "info",
    summary: (c) => `Refresh token rotated for ${who(c)}`,
  },
  TOKEN_REVOKED: {
    label: "Session revoked",
    category: "auth",
    severity: "warning",
    summary: (c) => `Session revoked for ${target(c)}`,
  },
  TOKEN_REUSE_DETECTED: {
    label: "Refresh-token reuse detected",
    category: "auth",
    severity: "critical",
    summary: (c) =>
      `Refresh-token reuse detected for ${target(c)} — sessions revoked`,
  },
  IDENTITY_LINKED: {
    label: "Linked identity",
    category: "auth",
    severity: "info",
    summary: (c) => `${who(c)} linked an identity`,
  },
  IDENTITY_UNLINKED: {
    label: "Unlinked identity",
    category: "auth",
    severity: "info",
    summary: (c) => `${who(c)} unlinked an identity`,
  },
  ACCOUNT_MIGRATED: {
    label: "Account migrated",
    category: "auth",
    severity: "info",
    summary: (c) => `${target(c)}'s account was migrated`,
  },
  // Break-glass
  BREAK_GLASS_ACTIVATED: {
    label: "Break-glass activated",
    category: "admin",
    severity: "critical",
    summary: (c) => `${who(c)} activated break-glass admin login`,
  },
  BREAK_GLASS_DEACTIVATED: {
    label: "Break-glass deactivated",
    category: "admin",
    severity: "warning",
    summary: (c) => `${who(c)} deactivated break-glass admin login`,
  },
  BREAK_GLASS_USED: {
    label: "Break-glass used",
    category: "admin",
    severity: "critical",
    summary: (c) => `${who(c)} signed in via break-glass`,
  },
  PASSWORD_LOGIN_BLOCKED: {
    label: "Password login blocked",
    category: "auth",
    severity: "warning",
    summary: (c) => `Password login blocked for ${who(c)}`,
  },
  // SSO
  SSO_CONFIG_CREATED: {
    label: "Created SSO config",
    category: "sso",
    severity: "info",
    summary: (c) => `${who(c)} created an SSO configuration`,
  },
  SSO_CONFIG_UPDATED: {
    label: "Updated SSO config",
    category: "sso",
    severity: "warning",
    summary: (c) => `${who(c)} updated the SSO configuration`,
  },
  SSO_CONFIG_DELETED: {
    label: "Deleted SSO config",
    category: "sso",
    severity: "critical",
    summary: (c) => `${who(c)} deleted an SSO configuration`,
  },
  SSO_TEST_CONNECTION: {
    label: "Tested SSO connection",
    category: "sso",
    severity: "info",
    summary: (c) => `${who(c)} ran an SSO test connection`,
  },
  SSO_DOMAIN_ADDED: {
    label: "Added SSO domain",
    category: "sso",
    severity: "info",
    summary: (c) => `${who(c)} added a domain to SSO`,
  },
  SSO_DOMAIN_VERIFIED: {
    label: "Verified SSO domain",
    category: "sso",
    severity: "info",
    summary: (c) => `Domain verified for ${org(c)}`,
  },
  SSO_DOMAIN_VERIFICATION_FAILED: {
    label: "Domain verification failed",
    category: "sso",
    severity: "warning",
    summary: (c) => {
      const reason = c.metadata?.reason
        ? ` (${String(c.metadata.reason)})`
        : "";
      const domain = c.metadata?.domain
        ? ` for ${String(c.metadata.domain)}`
        : "";
      return `SSO domain verification failed${domain}${reason}`;
    },
  },
  SSO_DOMAIN_REMOVED: {
    label: "Removed SSO domain",
    category: "sso",
    severity: "warning",
    summary: (c) => `${who(c)} removed a domain from SSO`,
  },
  SSO_CERT_EXPIRY_WARNING: {
    label: "SSO certificate expiring",
    category: "sso",
    severity: "warning",
    summary: (c) => `SSO certificate for ${org(c)} is approaching expiry`,
  },
  SSO_CERT_ROTATED: {
    label: "Rotated SSO certificate",
    category: "sso",
    severity: "info",
    summary: (c) => `${who(c)} rotated an SSO certificate`,
  },
  BACKCHANNEL_LOGOUT_RECEIVED: {
    label: "Backchannel logout received",
    category: "sso",
    severity: "info",
    summary: (c) => `Backchannel logout received for ${target(c)}`,
  },
  EMAIL_RECONCILED: {
    label: "Email reconciled",
    category: "sso",
    severity: "info",
    summary: (c) => `Email reconciled for ${target(c)}`,
  },
  // SCIM
  SCIM_TOKEN_CREATED: {
    label: "Created SCIM token",
    category: "scim",
    severity: "warning",
    summary: (c) => `${who(c)} created a SCIM provisioning token`,
  },
  SCIM_TOKEN_ROTATED: {
    label: "Rotated SCIM token",
    category: "scim",
    severity: "warning",
    summary: (c) => `${who(c)} rotated a SCIM token`,
  },
  SCIM_TOKEN_REVOKED: {
    label: "Revoked SCIM token",
    category: "scim",
    severity: "warning",
    summary: (c) => `${who(c)} revoked a SCIM token`,
  },
  USER_AUTO_PROVISIONED: {
    label: "User auto-provisioned via SSO",
    category: "sso",
    severity: "info",
    summary: (c) => `${target(c)} was auto-provisioned via SSO`,
  },
  USER_DEPROVISIONED: {
    label: "User deprovisioned",
    category: "scim",
    severity: "warning",
    summary: (c) => `${target(c)} was deprovisioned`,
  },
  ROLE_MAPPED_FROM_IDP: {
    label: "Role mapped from IdP",
    category: "sso",
    severity: "info",
    summary: (c) => `Role assigned to ${target(c)} from IdP claim`,
  },
  ROLE_MAPPED_MANUALLY_OVERRIDDEN: {
    label: "Role override applied",
    category: "sso",
    severity: "warning",
    summary: (c) =>
      `${who(c)} manually overrode a role mapping for ${target(c)}`,
  },
  // Members / invites
  MEMBER_INVITED: {
    label: "Invited member",
    category: "member",
    severity: "info",
    summary: (c) => `${who(c)} invited ${target(c)}`,
  },
  MEMBER_IDD_CHANGED: {
    label: "Updated IDD flag",
    category: "member",
    severity: "info",
    summary: (c) => {
      const next =
        (c.metadata as { isIDD?: boolean } | null)?.isIDD === true
          ? "marked"
          : "cleared";
      return `${who(c)} ${next} the IDD flag for ${target(c)}`;
    },
  },
  MEMBER_INVITE_REVOKED: {
    label: "Revoked invite",
    category: "member",
    severity: "warning",
    summary: (c) =>
      `${who(c)} revoked an invite${
        c.targetUserEmail ? ` for ${c.targetUserEmail}` : ""
      }`,
  },
  MEMBER_INVITE_ACCEPTED: {
    label: "Accepted invite",
    category: "member",
    severity: "info",
    summary: (c) => `${who(c)} accepted their invite to ${org(c)}`,
  },
  MEMBER_ROLE_CHANGED: {
    label: "Changed member role",
    category: "member",
    severity: "warning",
    summary: (c) =>
      `${who(c)} changed ${target(c)}'s role${
        c.metadata?.from ? ` from ${String(c.metadata.from)}` : ""
      }${c.metadata?.to ? ` to ${String(c.metadata.to)}` : ""}`,
  },
  MEMBER_REMOVED: {
    label: "Removed member",
    category: "member",
    severity: "warning",
    summary: (c) => `${who(c)} removed ${target(c)} from ${org(c)}`,
  },
  MEMBER_BANNED: {
    label: "Banned member",
    category: "member",
    severity: "critical",
    summary: (c) => `${who(c)} banned ${target(c)}`,
  },
  MEMBER_UNBANNED: {
    label: "Unbanned member",
    category: "member",
    severity: "warning",
    summary: (c) => `${who(c)} unbanned ${target(c)}`,
  },
  MEMBER_PROMOTED: {
    label: "Promoted member",
    category: "member",
    severity: "warning",
    summary: (c) => `${who(c)} promoted ${target(c)}`,
  },
  MEMBER_DEMOTED: {
    label: "Demoted member",
    category: "member",
    severity: "warning",
    summary: (c) => `${who(c)} demoted ${target(c)}`,
  },
  // Classes
  CLASS_CREATED: {
    label: "Created class",
    category: "class",
    severity: "info",
    summary: (c) =>
      `${who(c)} created a class${
        c.metadata?.className ? ` (${String(c.metadata.className)})` : ""
      }`,
  },
  CLASS_UPDATED: {
    label: "Updated class",
    category: "class",
    severity: "info",
    summary: (c) => `${who(c)} updated a class`,
  },
  CLASS_ARCHIVED: {
    label: "Archived class",
    category: "class",
    severity: "warning",
    summary: (c) => `${who(c)} archived a class`,
  },
  CLASS_TEACHER_ASSIGNED: {
    label: "Assigned teacher",
    category: "class",
    severity: "info",
    summary: (c) => `${who(c)} assigned ${target(c)} as teacher`,
  },
  STUDENT_ENROLLED: {
    label: "Enrolled student",
    category: "class",
    severity: "info",
    summary: (c) => `${who(c)} enrolled ${target(c)}`,
  },
  STUDENT_UNENROLLED: {
    label: "Removed student",
    category: "class",
    severity: "warning",
    summary: (c) => `${who(c)} removed ${target(c)} from a class`,
  },
  STUDENT_ENROLLED_BULK: {
    label: "Bulk enrolled students",
    category: "class",
    severity: "info",
    summary: (c) =>
      `${who(c)} enrolled ${
        (c.metadata?.count as number | undefined) ?? "multiple"
      } students`,
  },
  JOIN_CODE_GENERATED: {
    label: "Generated join code",
    category: "class",
    severity: "info",
    summary: (c) => `${who(c)} generated a class join code`,
  },
  JOIN_CODE_REVOKED: {
    label: "Revoked join code",
    category: "class",
    severity: "warning",
    summary: (c) => `${who(c)} revoked a class join code`,
  },
  // Curriculum
  CURRICULUM_PUBLISHED: {
    label: "Published curriculum",
    category: "curriculum",
    severity: "info",
    summary: (c) => `${who(c)} published curriculum content`,
  },
  SETTINGS_UPDATED: {
    label: "Updated settings",
    category: "tenant",
    severity: "info",
    summary: (c) => `${who(c)} updated settings`,
  },
  SUBSCRIPTION_CHANGED: {
    label: "Subscription changed",
    category: "tenant",
    severity: "warning",
    summary: (c) => `Subscription changed for ${org(c)}`,
  },
  // Tenant / admin
  TENANT_CREATED: {
    label: "Created tenant",
    category: "tenant",
    severity: "info",
    summary: (c) => `${who(c)} created a tenant`,
  },
  TENANT_UPDATED: {
    label: "Updated tenant",
    category: "tenant",
    severity: "warning",
    summary: (c) => `${who(c)} updated tenant settings`,
  },
  TENANT_SUSPENDED: {
    label: "Suspended tenant",
    category: "tenant",
    severity: "critical",
    summary: (c) => `${who(c)} suspended ${org(c)}`,
  },
  TENANT_UPDATED_BY_PLATFORM: {
    label: "Updated by Thorne support",
    category: "tenant",
    severity: "warning",
    summary: (c) => `Thorne support (${who(c)}) updated ${org(c)}`,
  },
  MEMBER_CAP_UPDATED: {
    label: "Member cap updated",
    category: "tenant",
    severity: "warning",
    summary: (c) => `${who(c)} updated the member cap for ${org(c)}`,
  },
  CONTRACT_RENEWED: {
    label: "Renewed contract",
    category: "tenant",
    severity: "info",
    summary: (c) => `${who(c)} renewed the contract for ${org(c)}`,
  },
  POOL_CONFIG_UPDATED: {
    label: "Pool config updated",
    category: "tenant",
    severity: "warning",
    summary: (c) => `${who(c)} updated the pool configuration for ${org(c)}`,
  },
  ADMIN_INVITE_CREATED: {
    label: "Invited admin",
    category: "admin",
    severity: "warning",
    summary: (c) => `${who(c)} invited a Thorne admin`,
  },
  ADMIN_INVITE_REVOKED: {
    label: "Revoked admin invite",
    category: "admin",
    severity: "warning",
    summary: (c) => `${who(c)} revoked a Thorne admin invite`,
  },
  ADMIN_INVITE_ACCEPTED: {
    label: "Admin invite accepted",
    category: "admin",
    severity: "info",
    summary: (c) => `${who(c)} accepted a Thorne admin invite`,
  },
  ADMIN_ROLE_CHANGED: {
    label: "Changed admin role",
    category: "admin",
    severity: "warning",
    summary: (c) => `${who(c)} changed an admin role`,
  },
  ADMIN_STATUS_CHANGED: {
    label: "Changed admin status",
    category: "admin",
    severity: "warning",
    summary: (c) => `${who(c)} changed an admin's status`,
  },
  ADMIN_PASSWORD_CHANGED: {
    label: "Changed admin password",
    category: "admin",
    severity: "warning",
    summary: (c) => `${who(c)} changed their password`,
  },
  AUDIT_REPORT_GENERATED: {
    label: "Generated audit report",
    category: "system",
    severity: "info",
    summary: (c) => `${who(c)} generated an audit report`,
  },
  AUDIT_REPORT_EXPORTED: {
    label: "Exported audit report",
    category: "system",
    severity: "warning",
    summary: (c) => `${who(c)} exported an audit report`,
  },
  ORG_AUDIT_VIEWED: {
    label: "Viewed org audit (support access)",
    category: "admin",
    severity: "warning",
    summary: (c) => `${who(c)} viewed audit logs for ${org(c)}`,
  },
  ORG_AUDIT_VIEWED_BY_PLATFORM: {
    label: "Audit viewed by Thorne support",
    category: "admin",
    severity: "warning",
    summary: (c) => `Thorne support (${who(c)}) viewed your audit logs`,
  },

  // ── Legacy event labels ──────────────────────────────────────────────
  // Old enum names still stored in DB rows from before the 2026-04-27
  // human-readable rework migration.
  SSO_CONFIG_ENABLED: {
    label: "Enabled SSO config",
    category: "sso",
    severity: "info",
    summary: (c) => `${who(c)} enabled an SSO configuration`,
  },
  SSO_CONFIG_DISABLED: {
    label: "Disabled SSO config",
    category: "sso",
    severity: "warning",
    summary: (c) => `${who(c)} disabled an SSO configuration`,
  },
  DOMAIN_VERIFICATION_INITIATED: {
    label: "Initiated domain verification",
    category: "sso",
    severity: "info",
    summary: (c) => `${who(c)} initiated domain verification`,
  },
  DOMAIN_VERIFIED: {
    label: "Domain verified",
    category: "sso",
    severity: "info",
    summary: (c) => `Domain verified for ${org(c)}`,
  },
  DOMAIN_VERIFICATION_FAILED: {
    label: "Domain verification failed",
    category: "sso",
    severity: "warning",
    summary: (c) => `Domain verification failed for ${org(c)}`,
  },
  DOMAIN_REMOVED: {
    label: "Domain removed",
    category: "sso",
    severity: "warning",
    summary: (c) => `${who(c)} removed a domain from ${org(c)}`,
  },
  CERT_UPLOADED: {
    label: "Certificate uploaded",
    category: "sso",
    severity: "info",
    summary: (c) => `${who(c)} uploaded a certificate`,
  },
  CERT_ROTATED: {
    label: "Certificate rotated",
    category: "sso",
    severity: "info",
    summary: (c) => `Certificate rotated for ${org(c)}`,
  },
  CERT_EXPIRED_WARNING: {
    label: "Certificate expiry warning",
    category: "sso",
    severity: "warning",
    summary: (c) => `Certificate nearing expiry for ${org(c)}`,
  },
  CERT_AUTO_ROTATED: {
    label: "Certificate auto-rotated",
    category: "sso",
    severity: "info",
    summary: (c) => `Certificate auto-rotated for ${org(c)}`,
  },
  SSO_LOGIN_SUCCESS: {
    label: "SSO login succeeded",
    category: "auth",
    severity: "info",
    summary: (c) => `${who(c)} signed in via SSO`,
  },
  SSO_LOGIN_FAILED: {
    label: "SSO login failed",
    category: "auth",
    severity: "warning",
    summary: (c) => `SSO login failed for ${org(c)}`,
  },
  SSO_LOGOUT: {
    label: "SSO logout",
    category: "auth",
    severity: "info",
    summary: (c) => `${who(c)} signed out via SSO`,
  },
  ROLE_MANUALLY_OVERRIDDEN: {
    label: "Role manually overridden",
    category: "member",
    severity: "warning",
    summary: (c) => `${who(c)} manually overrode a role mapping`,
  },
  SCIM_USER_CREATED: {
    label: "SCIM user created",
    category: "scim",
    severity: "info",
    summary: (c) => `User provisioned via SCIM in ${org(c)}`,
  },
  SCIM_USER_UPDATED: {
    label: "SCIM user updated",
    category: "scim",
    severity: "info",
    summary: (c) => `User updated via SCIM in ${org(c)}`,
  },
  SCIM_USER_DEACTIVATED: {
    label: "SCIM user deactivated",
    category: "scim",
    severity: "warning",
    summary: (c) => `User deactivated via SCIM in ${org(c)}`,
  },
  SCIM_GROUP_CREATED: {
    label: "SCIM group created",
    category: "scim",
    severity: "info",
    summary: (c) => `Group created via SCIM in ${org(c)}`,
  },
  SCIM_GROUP_UPDATED: {
    label: "SCIM group updated",
    category: "scim",
    severity: "info",
    summary: (c) => `Group updated via SCIM in ${org(c)}`,
  },
  SCIM_GROUP_DELETED: {
    label: "SCIM group deleted",
    category: "scim",
    severity: "warning",
    summary: (c) => `Group deleted via SCIM in ${org(c)}`,
  },
  SCIM_SYNC_COMPLETED: {
    label: "SCIM sync completed",
    category: "scim",
    severity: "info",
    summary: (c) => `SCIM sync completed for ${org(c)}`,
  },
  CERT_EXPIRING_SOON: {
    label: "Certificate expiring soon",
    category: "sso",
    severity: "warning",
    summary: (c) => `Certificate expiring soon for ${org(c)}`,
  },
  BACKCHANNEL_LOGOUT_PROCESSED: {
    label: "Backchannel logout processed",
    category: "auth",
    severity: "info",
    summary: (c) => `Backchannel logout processed for ${org(c)}`,
  },
  BACKCHANNEL_LOGOUT_FAILED: {
    label: "Backchannel logout failed",
    category: "auth",
    severity: "warning",
    summary: (c) => `Backchannel logout failed for ${org(c)}`,
  },
  EMAIL_RECONCILIATION_SUCCESS: {
    label: "Email reconciliation succeeded",
    category: "auth",
    severity: "info",
    summary: (c) => `Email reconciled for ${who(c)}`,
  },
  EMAIL_RECONCILIATION_COLLISION: {
    label: "Email reconciliation collision",
    category: "auth",
    severity: "warning",
    summary: (c) => `Email reconciliation collision for ${who(c)}`,
  },
  AUTH_LOGIN_SSO_REQUIRED_REJECTED: {
    label: "Password login blocked (SSO required)",
    category: "auth",
    severity: "warning",
    summary: (c) => `Password login rejected — SSO required for ${who(c)}`,
  },
};
