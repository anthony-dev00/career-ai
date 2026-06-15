-- AlterEnum: add SSO email reconciliation audit events
-- These events fire when a user's IdP email drifts from the stored SsoIdentity.email.
-- Separate migration (not combined with perf-indexes migration) because
-- Postgres requires ALTER TYPE ADD VALUE statements to each be committed
-- before the new values become usable in the same transaction.

ALTER TYPE "SsoAuditEvent" ADD VALUE 'EMAIL_RECONCILIATION_SUCCESS';
ALTER TYPE "SsoAuditEvent" ADD VALUE 'EMAIL_RECONCILIATION_COLLISION';
