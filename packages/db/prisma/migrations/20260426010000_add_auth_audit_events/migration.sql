-- AlterEnum: add web-tier auth audit events.
--
-- The web tier emits audit events for refresh, password-reset, and SSO-only
-- rejection paths. Mapping these onto matching SsoAuditEvent enum values
-- requires extending the enum so the apps/auth /api/audit/events POST
-- route can persist them as first-class events instead of falling back to
-- a generic value (or being dropped on the floor as it was before C1).
--
-- Postgres requires each ALTER TYPE ADD VALUE to commit before the new
-- value becomes usable, hence the standalone migration file (same pattern
-- as 20260413080000_sso_email_reconciliation_enums).

ALTER TYPE "SsoAuditEvent" ADD VALUE 'AUTH_REFRESH_SUCCESS';
ALTER TYPE "SsoAuditEvent" ADD VALUE 'AUTH_REFRESH_FAILED';
ALTER TYPE "SsoAuditEvent" ADD VALUE 'AUTH_PASSWORD_RESET_REQUESTED';
ALTER TYPE "SsoAuditEvent" ADD VALUE 'AUTH_PASSWORD_RESET_COMPLETED';
ALTER TYPE "SsoAuditEvent" ADD VALUE 'AUTH_PASSWORD_RESET_SSO_BLOCKED';
ALTER TYPE "SsoAuditEvent" ADD VALUE 'AUTH_LOGIN_SSO_REQUIRED_REJECTED';
