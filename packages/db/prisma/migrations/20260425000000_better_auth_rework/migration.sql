-- ════════════════════════════════════════════════════════════════════════
-- 2026-04-25 — Better-auth migration architectural rework
-- ════════════════════════════════════════════════════════════════════════
--
-- Consolidates the entire better-auth cutover into a single migration.
-- Pre-launch (zero rows in any auth-owned table); idempotent under
-- `prisma migrate reset`. Covers the following architectural changes:
--
--   1. Create the better-auth-owned tables that previously lived only as
--      `prisma db push`-generated state: sessions, accounts, verifications,
--      jwks, invitations. (Names match better-auth defaults — the legacy
--      `ba_` prefix has been retired.)
--   2. Fold the `admins` table into `users`. Adds role/admin_role/banned/
--      ban_reason/ban_expires_at/email_verified/email_verified_at columns
--      to `users`; rebuilds `email_verified` from a nullable timestamp
--      into a required boolean. Drops the standalone `admins` and
--      `admin_invites` tables.
--   3. Rewires every `*_admin_id` column that pointed at `admins` to a
--      `*_user_id` column that points at `users`. Affects
--      organizations.created_by_admin_id, organization_members.invited_by_admin_id,
--      user_invites.created_by_admin_id / revoked_by_admin_id,
--      admin_organization_assignments.admin_id / assigned_by_admin_id,
--      admin_simulation_generation_batches.admin_id.
--   4. Drop the legacy SCIM tables (scim_configs, scim_groups,
--      scim_group_members) and create `scim_providers` for
--      @better-auth/scim's per-connection rows.
--   5. Drop the parallel `ba_sso_providers` table — `sso_configs` is now
--      the single source of truth for @better-auth/sso. Adds the
--      plugin's required columns (`oidc_config`, `saml_config`,
--      `created_by_user_id`, `primary_domain`) to `sso_configs`.
--   6. Drop SLO_INITIATED / SLO_COMPLETED enum values from SsoAuditEvent
--      via the type-rebuild pattern (transaction-safe).
--
-- ── Data-preservation notes ────────────────────────────────────────────
-- Pre-launch: zero rows in any of the tables touched. The script is
-- written defensively (uses IF EXISTS / IF NOT EXISTS) so reruns are
-- idempotent. There is no data migration step because there is no data.
--
-- NOTE: Prisma's migration runner wraps each migration in a transaction
-- by default; explicit BEGIN/COMMIT removed. The enum type-rebuild
-- pattern below is transaction-safe.
-- ════════════════════════════════════════════════════════════════════════

-- ── 1. Drop FKs that point INTO tables we're dropping ─────────────────
-- ScimGroup → SsoConfig / scim_groups → sso_configs
-- ScimGroupMember → ScimGroup
-- ScimConfig → SsoConfig
-- BaSsoProvider has no FKs into it.

ALTER TABLE IF EXISTS "scim_configs"
  DROP CONSTRAINT IF EXISTS "scim_configs_sso_config_id_fkey";
ALTER TABLE IF EXISTS "scim_groups"
  DROP CONSTRAINT IF EXISTS "scim_groups_sso_config_id_fkey";
ALTER TABLE IF EXISTS "scim_group_members"
  DROP CONSTRAINT IF EXISTS "scim_group_members_group_id_fkey";

-- ── 2. Drop FKs that reference admins(id) ──────────────────────────────

ALTER TABLE IF EXISTS "admin_invites"
  DROP CONSTRAINT IF EXISTS "admin_invites_created_by_admin_id_fkey";
ALTER TABLE IF EXISTS "admin_invites"
  DROP CONSTRAINT IF EXISTS "admin_invites_revoked_by_admin_id_fkey";
ALTER TABLE IF EXISTS "admin_organization_assignments"
  DROP CONSTRAINT IF EXISTS "admin_organization_assignments_admin_id_fkey";
ALTER TABLE IF EXISTS "admin_organization_assignments"
  DROP CONSTRAINT IF EXISTS "admin_organization_assignments_assigned_by_admin_id_fkey";
ALTER TABLE IF EXISTS "admin_simulation_generation_batches"
  DROP CONSTRAINT IF EXISTS "admin_simulation_generation_batches_admin_id_fkey";
ALTER TABLE IF EXISTS "organization_members"
  DROP CONSTRAINT IF EXISTS "organization_members_invited_by_admin_id_fkey";
ALTER TABLE IF EXISTS "organizations"
  DROP CONSTRAINT IF EXISTS "organizations_created_by_admin_id_fkey";
ALTER TABLE IF EXISTS "user_invites"
  DROP CONSTRAINT IF EXISTS "user_invites_created_by_admin_id_fkey";
ALTER TABLE IF EXISTS "user_invites"
  DROP CONSTRAINT IF EXISTS "user_invites_revoked_by_admin_id_fkey";

-- ── 3. Drop legacy indexes that referenced admin_id columns ────────────

DROP INDEX IF EXISTS "admin_organization_assignments_admin_id_idx";
DROP INDEX IF EXISTS "admin_organization_assignments_admin_id_organization_id_key";
DROP INDEX IF EXISTS "admin_organization_assignments_assigned_by_admin_id_idx";
DROP INDEX IF EXISTS "cv_analysis_sessions_pdf_hash_idx";

-- ── 4. Drop legacy tables ──────────────────────────────────────────────

DROP TABLE IF EXISTS "scim_group_members";
DROP TABLE IF EXISTS "scim_groups";
DROP TABLE IF EXISTS "scim_configs";
DROP TABLE IF EXISTS "ba_sso_providers";
DROP TABLE IF EXISTS "admin_invites";
DROP TABLE IF EXISTS "admins";

-- ── 5. Rename remaining ba_* tables to their default names ─────────────
-- No-ops on fresh DBs (tables don't exist); useful where prior
-- `prisma db push` had already created the ba_-prefixed variants.

ALTER TABLE IF EXISTS "ba_sessions"      RENAME TO "sessions";
ALTER TABLE IF EXISTS "ba_accounts"      RENAME TO "accounts";
ALTER TABLE IF EXISTS "ba_verifications" RENAME TO "verifications";
ALTER TABLE IF EXISTS "ba_jwks"          RENAME TO "jwks";
ALTER TABLE IF EXISTS "ba_invitations"   RENAME TO "invitations";

-- Carry-over index renames for the same reason.
ALTER INDEX IF EXISTS "ba_sessions_token_key"          RENAME TO "sessions_token_key";
ALTER INDEX IF EXISTS "ba_sessions_user_id_idx"        RENAME TO "sessions_user_id_idx";
ALTER INDEX IF EXISTS "ba_sessions_expires_at_idx"     RENAME TO "sessions_expires_at_idx";
ALTER INDEX IF EXISTS "ba_accounts_provider_id_account_id_key"
                                                       RENAME TO "accounts_provider_id_account_id_key";
ALTER INDEX IF EXISTS "ba_accounts_user_id_idx"        RENAME TO "accounts_user_id_idx";
ALTER INDEX IF EXISTS "ba_verifications_identifier_idx" RENAME TO "verifications_identifier_idx";
ALTER INDEX IF EXISTS "ba_invitations_organization_id_idx" RENAME TO "invitations_organization_id_idx";
ALTER INDEX IF EXISTS "ba_invitations_email_idx"       RENAME TO "invitations_email_idx";
ALTER INDEX IF EXISTS "ba_invitations_inviter_id_idx"  RENAME TO "invitations_inviter_id_idx";

-- ── 6. Create better-auth-owned tables (no-op if rename already did) ───

CREATE TABLE IF NOT EXISTS "sessions" (
  "id"                     TEXT NOT NULL,
  "token"                  TEXT NOT NULL,
  "user_id"                TEXT NOT NULL,
  "expires_at"             TIMESTAMPTZ(3) NOT NULL,
  "ip_address"             TEXT,
  "user_agent"             TEXT,
  "active_organization_id" TEXT,
  "impersonated_by"        TEXT,
  "created_at"             TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"             TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "accounts" (
  "id"                       TEXT NOT NULL,
  "account_id"               TEXT NOT NULL,
  "provider_id"              TEXT NOT NULL,
  "user_id"                  TEXT NOT NULL,
  "access_token"             TEXT,
  "refresh_token"            TEXT,
  "id_token"                 TEXT,
  "access_token_expires_at"  TIMESTAMPTZ(3),
  "refresh_token_expires_at" TIMESTAMPTZ(3),
  "scope"                    TEXT,
  "password"                 TEXT,
  "created_at"               TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"               TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "verifications" (
  "id"         TEXT NOT NULL,
  "identifier" TEXT NOT NULL,
  "value"      TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "verifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "jwks" (
  "id"          TEXT NOT NULL,
  "public_key"  TEXT NOT NULL,
  "private_key" TEXT NOT NULL,
  "created_at"  TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "jwks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "invitations" (
  "id"              TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "email"           TEXT NOT NULL,
  "role"            TEXT NOT NULL,
  "status"          TEXT NOT NULL DEFAULT 'pending',
  "expires_at"      TIMESTAMPTZ(3) NOT NULL,
  "inviter_id"      TEXT NOT NULL,
  "created_at"      TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "sessions_token_key" ON "sessions"("token");
CREATE INDEX IF NOT EXISTS "sessions_user_id_idx" ON "sessions"("user_id");
CREATE INDEX IF NOT EXISTS "sessions_expires_at_idx" ON "sessions"("expires_at");
CREATE INDEX IF NOT EXISTS "accounts_user_id_idx" ON "accounts"("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "accounts_provider_id_account_id_key" ON "accounts"("provider_id", "account_id");
CREATE INDEX IF NOT EXISTS "verifications_identifier_idx" ON "verifications"("identifier");
CREATE INDEX IF NOT EXISTS "invitations_organization_id_idx" ON "invitations"("organization_id");
CREATE INDEX IF NOT EXISTS "invitations_email_idx" ON "invitations"("email");
CREATE INDEX IF NOT EXISTS "invitations_inviter_id_idx" ON "invitations"("inviter_id");

-- ── 7. Fold admins table into users ────────────────────────────────────
-- Schema collapses the AdminRole union onto users.admin_role + role='admin'.

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "admin_role"        "AdminRole",
  ADD COLUMN IF NOT EXISTS "ban_expires_at"    TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "ban_reason"        TEXT,
  ADD COLUMN IF NOT EXISTS "banned"            BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "email_verified_at" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "role"              TEXT NOT NULL DEFAULT 'user';

-- Convert email_verified from nullable timestamp to required boolean.
-- Pre-launch: zero rows, so a drop-and-recreate is safe and matches the
-- schema's default (false).
ALTER TABLE "users" DROP COLUMN IF EXISTS "email_verified";
ALTER TABLE "users" ADD COLUMN "email_verified" BOOLEAN NOT NULL DEFAULT false;

-- ── 8. Rewire *_admin_id columns to *_user_id ──────────────────────────

-- admin_organization_assignments
ALTER TABLE "admin_organization_assignments"
  DROP COLUMN IF EXISTS "admin_id",
  DROP COLUMN IF EXISTS "assigned_by_admin_id",
  ADD COLUMN IF NOT EXISTS "user_id"             TEXT NOT NULL,
  ADD COLUMN IF NOT EXISTS "assigned_by_user_id" TEXT;

CREATE INDEX IF NOT EXISTS "admin_organization_assignments_user_id_idx"
  ON "admin_organization_assignments"("user_id");
CREATE INDEX IF NOT EXISTS "admin_organization_assignments_assigned_by_user_id_idx"
  ON "admin_organization_assignments"("assigned_by_user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "admin_organization_assignments_user_id_organization_id_key"
  ON "admin_organization_assignments"("user_id", "organization_id");

ALTER TABLE "admin_organization_assignments"
  DROP CONSTRAINT IF EXISTS "admin_organization_assignments_user_id_fkey";
ALTER TABLE "admin_organization_assignments"
  ADD CONSTRAINT "admin_organization_assignments_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "admin_organization_assignments"
  DROP CONSTRAINT IF EXISTS "admin_organization_assignments_assigned_by_user_id_fkey";
ALTER TABLE "admin_organization_assignments"
  ADD CONSTRAINT "admin_organization_assignments_assigned_by_user_id_fkey"
    FOREIGN KEY ("assigned_by_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- organizations
ALTER TABLE "organizations"
  DROP COLUMN IF EXISTS "created_by_admin_id",
  ADD COLUMN IF NOT EXISTS "created_by_user_id" TEXT,
  ADD COLUMN IF NOT EXISTS "metadata"           JSONB;

ALTER TABLE "organizations"
  DROP CONSTRAINT IF EXISTS "organizations_created_by_user_id_fkey";
ALTER TABLE "organizations"
  ADD CONSTRAINT "organizations_created_by_user_id_fkey"
    FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- organization_members
ALTER TABLE "organization_members"
  DROP COLUMN IF EXISTS "invited_by_admin_id",
  ADD COLUMN IF NOT EXISTS "invited_by_user_id" TEXT;

ALTER TABLE "organization_members"
  DROP CONSTRAINT IF EXISTS "organization_members_invited_by_user_id_fkey";
ALTER TABLE "organization_members"
  ADD CONSTRAINT "organization_members_invited_by_user_id_fkey"
    FOREIGN KEY ("invited_by_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- user_invites
ALTER TABLE "user_invites"
  DROP COLUMN IF EXISTS "created_by_admin_id",
  DROP COLUMN IF EXISTS "revoked_by_admin_id",
  ADD COLUMN IF NOT EXISTS "admin_role"         "AdminRole",
  ADD COLUMN IF NOT EXISTS "created_by_user_id" TEXT,
  ADD COLUMN IF NOT EXISTS "revoked_by_user_id" TEXT,
  ALTER COLUMN "organization_id" DROP NOT NULL;

ALTER TABLE "user_invites"
  DROP CONSTRAINT IF EXISTS "user_invites_created_by_user_id_fkey";
ALTER TABLE "user_invites"
  ADD CONSTRAINT "user_invites_created_by_user_id_fkey"
    FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "user_invites"
  DROP CONSTRAINT IF EXISTS "user_invites_revoked_by_user_id_fkey";
ALTER TABLE "user_invites"
  ADD CONSTRAINT "user_invites_revoked_by_user_id_fkey"
    FOREIGN KEY ("revoked_by_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- admin_simulation_generation_batches: same column name, but now FKs into
-- users instead of the dropped admins table.
ALTER TABLE "admin_simulation_generation_batches"
  DROP CONSTRAINT IF EXISTS "admin_simulation_generation_batches_admin_id_fkey";
ALTER TABLE "admin_simulation_generation_batches"
  ADD CONSTRAINT "admin_simulation_generation_batches_admin_id_fkey"
    FOREIGN KEY ("admin_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- ── 9. New columns on sso_configs (Phase 9C source-of-truth) ───────────

ALTER TABLE "sso_configs"
  ADD COLUMN IF NOT EXISTS "oidc_config"        TEXT,
  ADD COLUMN IF NOT EXISTS "saml_config"        TEXT,
  ADD COLUMN IF NOT EXISTS "created_by_user_id" TEXT,
  ADD COLUMN IF NOT EXISTS "primary_domain"     TEXT;

CREATE INDEX IF NOT EXISTS "sso_configs_primary_domain_idx"
  ON "sso_configs" ("primary_domain");

-- ── 10. Create scim_providers (@better-auth/scim storage) ──────────────

CREATE TABLE IF NOT EXISTS "scim_providers" (
  "id"               TEXT        NOT NULL,
  "provider_id"      TEXT        NOT NULL,
  "scim_token"       TEXT        NOT NULL,
  "organization_id"  TEXT,
  "user_id"          TEXT,
  "created_at"       TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"       TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "scim_providers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "scim_providers_provider_id_key"
  ON "scim_providers" ("provider_id");
CREATE UNIQUE INDEX IF NOT EXISTS "scim_providers_scim_token_key"
  ON "scim_providers" ("scim_token");
CREATE INDEX IF NOT EXISTS "scim_providers_organization_id_idx"
  ON "scim_providers" ("organization_id");
CREATE INDEX IF NOT EXISTS "scim_providers_user_id_idx"
  ON "scim_providers" ("user_id");

-- ── 11. Recompose the cv_analysis_sessions composite index ─────────────

CREATE INDEX IF NOT EXISTS "cv_analysis_sessions_user_id_organization_id_pdf_hash_targe_idx"
  ON "cv_analysis_sessions" ("user_id", "organization_id", "pdf_hash", "target_role", "target_focus", "status");

-- ── 12. Drop SLO_INITIATED / SLO_COMPLETED enum values ─────────────────
-- Postgres can't drop enum values directly; the standard workaround is
-- a type rebuild. Pre-launch there are no rows referencing these values.

ALTER TYPE "SsoAuditEvent" RENAME TO "SsoAuditEvent_old";

CREATE TYPE "SsoAuditEvent" AS ENUM (
  'SSO_CONFIG_CREATED',
  'SSO_CONFIG_UPDATED',
  'SSO_CONFIG_ENABLED',
  'SSO_CONFIG_DISABLED',
  'DOMAIN_VERIFICATION_INITIATED',
  'DOMAIN_VERIFIED',
  'DOMAIN_VERIFICATION_FAILED',
  'DOMAIN_REMOVED',
  'CERT_UPLOADED',
  'CERT_ROTATED',
  'CERT_EXPIRED_WARNING',
  'CERT_AUTO_ROTATED',
  'SSO_LOGIN_SUCCESS',
  'SSO_LOGIN_FAILED',
  'SSO_LOGOUT',
  'PASSWORD_LOGIN_BLOCKED',
  'BREAK_GLASS_ACTIVATED',
  'BREAK_GLASS_DEACTIVATED',
  'IDENTITY_LINKED',
  'IDENTITY_UNLINKED',
  'ACCOUNT_MIGRATED',
  'USER_AUTO_PROVISIONED',
  'USER_DEPROVISIONED',
  'ROLE_MAPPED_FROM_IDP',
  'ROLE_MANUALLY_OVERRIDDEN',
  'SCIM_USER_CREATED',
  'SCIM_USER_UPDATED',
  'SCIM_USER_DEACTIVATED',
  'SCIM_GROUP_CREATED',
  'SCIM_GROUP_UPDATED',
  'SCIM_GROUP_DELETED',
  'SCIM_SYNC_COMPLETED',
  'TOKEN_REVOKED',
  'TOKEN_REUSE_DETECTED',
  'REFRESH_TOKEN_ROTATED',
  'CERT_EXPIRING_SOON',
  'BACKCHANNEL_LOGOUT_RECEIVED',
  'BACKCHANNEL_LOGOUT_PROCESSED',
  'BACKCHANNEL_LOGOUT_FAILED',
  'EMAIL_RECONCILIATION_SUCCESS',
  'EMAIL_RECONCILIATION_COLLISION',
  'AUDIT_REPORT_GENERATED',
  'AUDIT_REPORT_EXPORTED',
  'AUTH_LOGIN_SUCCESS',
  'AUTH_LOGIN_FAILED',
  'AUTH_SIGNUP_SUCCESS',
  'AUTH_LOGOUT_SUCCESS',
  'BREAK_GLASS_USED'
);

ALTER TABLE "sso_audit_logs"
  ALTER COLUMN "event" TYPE "SsoAuditEvent"
  USING "event"::text::"SsoAuditEvent";

DROP TYPE "SsoAuditEvent_old";
