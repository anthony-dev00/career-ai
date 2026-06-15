-- =====================================================================
-- 20260427000000_audit_human_readable_split
-- 1. Add new SsoAuditEvent enum values (must run BEFORE any INSERT
--    references the new values).
-- 2. Rename SsoAuditLog -> OrganizationAuditLog (table: sso_audit_logs
--    -> organization_audit_logs).
-- 3. Add denormalized name/summary columns to both audit tables.
-- 4. Backfill from User + Organization joins.
-- 5. Move 16 org-internal action types from AdminAuditLog ->
--    OrganizationAuditLog.
-- 6. Tighten NOT NULL on actionLabel + summary (and category).
-- 7. Create new indexes.
-- =====================================================================

-- 0. ADD NEW ENUM VALUES FIRST -------------------------------------------
-- Postgres requires ALTER TYPE ADD VALUE to commit before any statement
-- that USES the new value runs. Prisma migrate executes statements one at
-- a time, so listing each ADD VALUE here is sufficient.

ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'EMAIL_VERIFIED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SSO_CONFIG_DELETED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SSO_TEST_CONNECTION';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SSO_DOMAIN_ADDED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SSO_DOMAIN_VERIFIED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SSO_DOMAIN_REMOVED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SSO_CERT_EXPIRY_WARNING';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SSO_CERT_ROTATED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'EMAIL_RECONCILED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SCIM_TOKEN_CREATED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SCIM_TOKEN_ROTATED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SCIM_TOKEN_REVOKED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'ROLE_MAPPED_MANUALLY_OVERRIDDEN';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'MEMBER_INVITED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'MEMBER_INVITE_REVOKED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'MEMBER_INVITE_ACCEPTED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'MEMBER_ROLE_CHANGED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'MEMBER_REMOVED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'MEMBER_BANNED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'MEMBER_UNBANNED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'MEMBER_PROMOTED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'MEMBER_DEMOTED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'CLASS_CREATED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'CLASS_UPDATED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'CLASS_ARCHIVED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'CLASS_TEACHER_ASSIGNED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'STUDENT_ENROLLED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'STUDENT_UNENROLLED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'STUDENT_ENROLLED_BULK';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'JOIN_CODE_GENERATED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'JOIN_CODE_REVOKED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'CURRICULUM_PUBLISHED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SETTINGS_UPDATED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'SUBSCRIPTION_CHANGED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'TENANT_CREATED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'TENANT_UPDATED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'TENANT_SUSPENDED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'TENANT_UPDATED_BY_PLATFORM';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'MEMBER_CAP_UPDATED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'CONTRACT_RENEWED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'ADMIN_INVITE_CREATED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'ADMIN_INVITE_REVOKED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'ADMIN_INVITE_ACCEPTED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'ADMIN_ROLE_CHANGED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'ADMIN_STATUS_CHANGED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'ORG_AUDIT_VIEWED';
ALTER TYPE "SsoAuditEvent" ADD VALUE IF NOT EXISTS 'ORG_AUDIT_VIEWED_BY_PLATFORM';

-- 1. RENAME TABLE + INDEXES ---------------------------------------------
ALTER TABLE IF EXISTS "sso_audit_logs" RENAME TO "organization_audit_logs";

ALTER INDEX IF EXISTS "sso_audit_logs_pkey"
  RENAME TO "organization_audit_logs_pkey";
ALTER INDEX IF EXISTS "sso_audit_logs_organization_id_created_at_idx"
  RENAME TO "organization_audit_logs_organization_id_created_at_idx";
ALTER INDEX IF EXISTS "sso_audit_logs_user_id_created_at_idx"
  RENAME TO "organization_audit_logs_user_id_created_at_idx";
ALTER INDEX IF EXISTS "sso_audit_logs_event_created_at_idx"
  RENAME TO "organization_audit_logs_event_created_at_idx";

-- 2. ADD COLUMNS --------------------------------------------------------
ALTER TABLE "organization_audit_logs"
  ADD COLUMN IF NOT EXISTS "category"           TEXT,
  ADD COLUMN IF NOT EXISTS "actor_email"        TEXT,
  ADD COLUMN IF NOT EXISTS "actor_name"         TEXT,
  ADD COLUMN IF NOT EXISTS "target_user_id"     TEXT,
  ADD COLUMN IF NOT EXISTS "target_user_email"  TEXT,
  ADD COLUMN IF NOT EXISTS "target_user_name"   TEXT,
  ADD COLUMN IF NOT EXISTS "organization_name"  TEXT,
  ADD COLUMN IF NOT EXISTS "action_label"       TEXT,
  ADD COLUMN IF NOT EXISTS "summary"            TEXT,
  ADD COLUMN IF NOT EXISTS "correlation_id"     TEXT;

ALTER TABLE "admin_audit_logs"
  ADD COLUMN IF NOT EXISTS "actor_email"        TEXT,
  ADD COLUMN IF NOT EXISTS "actor_name"         TEXT,
  ADD COLUMN IF NOT EXISTS "target_user_id"     TEXT,
  ADD COLUMN IF NOT EXISTS "target_user_email"  TEXT,
  ADD COLUMN IF NOT EXISTS "target_user_name"   TEXT,
  ADD COLUMN IF NOT EXISTS "organization_name"  TEXT,
  ADD COLUMN IF NOT EXISTS "action_label"       TEXT,
  ADD COLUMN IF NOT EXISTS "summary"            TEXT,
  ADD COLUMN IF NOT EXISTS "correlation_id"     TEXT;

-- 3. BACKFILL -----------------------------------------------------------
-- 3a. Org audit: actor identity from users join.
-- (Postgres doesn't allow joining the UPDATE target inside FROM, so we use
-- a correlated subquery for the org-name lookup.)
UPDATE "organization_audit_logs" oal
SET "actor_email"       = u."email",
    "actor_name"        = u."name",
    "organization_name" = COALESCE(
      (SELECT o."name" FROM "organizations" o WHERE o."id" = oal."organization_id"),
      oal."organization_name"
    )
FROM "users" u
WHERE u."id" = oal."actor_id" AND oal."actor_email" IS NULL;

-- 3b. Org audit: target user fields from user_id.
UPDATE "organization_audit_logs" oal
SET "target_user_id"    = u."id",
    "target_user_email" = u."email",
    "target_user_name"  = u."name"
FROM "users" u
WHERE u."id" = oal."user_id" AND oal."target_user_email" IS NULL;

-- 3c. Admin audit: actor identity from users join + org name via subquery.
UPDATE "admin_audit_logs" aal
SET "actor_email"       = u."email",
    "actor_name"        = u."name",
    "organization_name" = COALESCE(
      (SELECT o."name" FROM "organizations" o WHERE o."id" = aal."organization_id"),
      aal."organization_name"
    )
FROM "users" u
WHERE u."id" = aal."admin_id" AND aal."actor_email" IS NULL;

-- 3d. Best-effort labels + summary for legacy rows. Code on the new path
-- writes these explicitly; this only covers pre-migration rows.
UPDATE "organization_audit_logs"
SET "action_label" = COALESCE("action_label", "event"::text),
    "summary"      = COALESCE("summary", '<legacy event: ' || "event"::text || '>'),
    "category"     = COALESCE("category", 'system');

UPDATE "admin_audit_logs"
SET "action_label" = COALESCE("action_label", "action"),
    "summary"      = COALESCE("summary", '<legacy event: ' || "action" || '>');

-- 4. MOVE ORG-INTERNAL ACTIONS -----------------------------------------
-- These 16 actions came from logCurriculumAudit and belong in the org
-- audit table. We DELETE from admin_audit_logs and INSERT into
-- organization_audit_logs in the same statement so the move is atomic.
WITH moved AS (
  DELETE FROM "admin_audit_logs"
  WHERE "action" IN (
    'STUDENT_ENROLLED', 'MEMBER_INVITED', 'MEMBER_REMOVED', 'MEMBER_SUSPENDED',
    'ROLE_CHANGED', 'CLASS_CREATED', 'CLASS_ARCHIVED', 'INVITE_SENT',
    'INVITE_REVOKED', 'INVITE_ACCEPTED', 'JOIN_CODE_GENERATED', 'JOIN_CODE_REVOKED',
    'SETTINGS_UPDATED', 'MEMBER_PROMOTED', 'MEMBER_DEMOTED', 'SUBSCRIPTION_CHANGED'
  )
  RETURNING *
)
INSERT INTO "organization_audit_logs" (
  "id", "organization_id", "user_id", "actor_id", "actor_type",
  "event", "category", "metadata",
  "actor_email", "actor_name", "target_user_id", "target_user_email", "target_user_name",
  "organization_name", "action_label", "summary", "correlation_id", "created_at"
)
SELECT
  "id",
  "organization_id",
  NULL::text,
  "admin_id",
  'USER'::"ActorType",
  CASE "action"
    WHEN 'STUDENT_ENROLLED'      THEN 'STUDENT_ENROLLED'
    WHEN 'MEMBER_INVITED'        THEN 'MEMBER_INVITED'
    WHEN 'MEMBER_REMOVED'        THEN 'MEMBER_REMOVED'
    WHEN 'MEMBER_SUSPENDED'      THEN 'MEMBER_BANNED'
    WHEN 'ROLE_CHANGED'          THEN 'MEMBER_ROLE_CHANGED'
    WHEN 'CLASS_CREATED'         THEN 'CLASS_CREATED'
    WHEN 'CLASS_ARCHIVED'        THEN 'CLASS_ARCHIVED'
    WHEN 'INVITE_SENT'           THEN 'MEMBER_INVITED'
    WHEN 'INVITE_REVOKED'        THEN 'MEMBER_INVITE_REVOKED'
    WHEN 'INVITE_ACCEPTED'       THEN 'MEMBER_INVITE_ACCEPTED'
    WHEN 'JOIN_CODE_GENERATED'   THEN 'JOIN_CODE_GENERATED'
    WHEN 'JOIN_CODE_REVOKED'     THEN 'JOIN_CODE_REVOKED'
    WHEN 'SETTINGS_UPDATED'      THEN 'SETTINGS_UPDATED'
    WHEN 'MEMBER_PROMOTED'       THEN 'MEMBER_PROMOTED'
    WHEN 'MEMBER_DEMOTED'        THEN 'MEMBER_DEMOTED'
    WHEN 'SUBSCRIPTION_CHANGED'  THEN 'SUBSCRIPTION_CHANGED'
  END::"SsoAuditEvent",
  CASE "action"
    WHEN 'STUDENT_ENROLLED'      THEN 'class'
    WHEN 'CLASS_CREATED'         THEN 'class'
    WHEN 'CLASS_ARCHIVED'        THEN 'class'
    WHEN 'JOIN_CODE_GENERATED'   THEN 'class'
    WHEN 'JOIN_CODE_REVOKED'     THEN 'class'
    WHEN 'SUBSCRIPTION_CHANGED'  THEN 'tenant'
    WHEN 'SETTINGS_UPDATED'      THEN 'tenant'
    ELSE 'member'
  END,
  "details",
  "actor_email", "actor_name", "target_user_id", "target_user_email", "target_user_name",
  "organization_name", "action_label", "summary", "correlation_id", "created_at"
FROM moved
ON CONFLICT ("id") DO NOTHING;

-- 5. TIGHTEN NOT NULL ---------------------------------------------------
ALTER TABLE "organization_audit_logs"
  ALTER COLUMN "category"     SET NOT NULL,
  ALTER COLUMN "action_label" SET NOT NULL,
  ALTER COLUMN "summary"      SET NOT NULL;

ALTER TABLE "admin_audit_logs"
  ALTER COLUMN "action_label" SET NOT NULL,
  ALTER COLUMN "summary"      SET NOT NULL;

-- 6. NEW INDEXES --------------------------------------------------------
CREATE INDEX IF NOT EXISTS "organization_audit_logs_organization_id_category_created_at_idx"
  ON "organization_audit_logs" ("organization_id", "category", "created_at");
CREATE INDEX IF NOT EXISTS "organization_audit_logs_correlation_id_idx"
  ON "organization_audit_logs" ("correlation_id");
CREATE INDEX IF NOT EXISTS "admin_audit_logs_correlation_id_idx"
  ON "admin_audit_logs" ("correlation_id");
CREATE INDEX IF NOT EXISTS "admin_audit_logs_admin_id_created_at_idx"
  ON "admin_audit_logs" ("admin_id", "created_at");
