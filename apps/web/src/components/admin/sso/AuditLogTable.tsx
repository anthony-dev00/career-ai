/**
 * Compatibility re-export.
 *
 * The original SSO-specific `AuditLogTable` lived here. As part of the
 * Phase 6 audit-logs rework, it is replaced by the shared
 * `AuditTable` component under `@/components/audit/AuditTable`. The new
 * component renders rows from BOTH `OrganizationAuditLog` and
 * `AdminAuditLog`. Existing imports (`AuditLogTable`) continue to work via
 * this alias.
 */
export { AuditTable as AuditLogTable } from "../../audit/AuditTable";
export type { AuditEntry } from "../../audit/AuditTable";
