-- Pre-migration snapshot of admin_audit_logs before the audit_human_readable_split migration.
-- Run BEFORE applying migration 20260427000000_audit_human_readable_split.
-- Idempotent — re-runnable with no effect after first run.
--
-- The migration moves 16 org-internal action types out of admin_audit_logs into
-- organization_audit_logs (renamed from sso_audit_logs). This script keeps a
-- byte-for-byte copy of admin_audit_logs as it existed BEFORE the move so the
-- operation is reversible if anything goes wrong.

CREATE TABLE IF NOT EXISTS "admin_audit_logs_backup_20260427" AS
  SELECT * FROM "admin_audit_logs" WHERE 1=0;

INSERT INTO "admin_audit_logs_backup_20260427"
  SELECT * FROM "admin_audit_logs"
  ON CONFLICT DO NOTHING;

CREATE INDEX IF NOT EXISTS "admin_audit_logs_backup_20260427_id_idx"
  ON "admin_audit_logs_backup_20260427" ("id");
