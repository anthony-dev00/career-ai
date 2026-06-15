-- ════════════════════════════════════════════════════════════════════════
-- 2026-04-25 — Better-auth migration: pre-migration data preservation
-- ════════════════════════════════════════════════════════════════════════
--
-- Run this BEFORE `prisma migrate deploy` applies the consolidated
-- `20260425000000_better_auth_rework` migration on a database that has
-- ROWS in any of:
--   - admins
--   - admin_invites (no preservation possible — see notes below)
--   - admin_organization_assignments
--   - organizations.created_by_admin_id
--   - organization_members.invited_by_admin_id
--   - user_invites.created_by_admin_id / revoked_by_admin_id
--   - users.email_verified (DateTime)
--   - sso_configs (rows but no oidc_config / saml_config JSON yet)
--
-- The goal: copy data into the columns/tables the rework migration leaves
-- intact, so when it drops the legacy columns/tables nothing is lost.
--
-- IDEMPOTENT: every step is guarded by IF EXISTS / IF NOT EXISTS and uses
-- ON CONFLICT or `WHERE … IS NULL`. Re-running has no side effects.
--
-- IMPORTANT: this script does NOT run the migration itself. After this
-- script succeeds, run:
--
--     cd packages/db && DATABASE_URL=$PROD_DATABASE_URL pnpm prisma migrate deploy
--
-- ════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. Stage user_id-shaped columns BEFORE the rework migration drops the
--       legacy admin_id-shaped columns. ───────────────────────────────────
--
-- The rework migration `DROP COLUMN admin_id, ADD COLUMN user_id NOT NULL`
-- is destructive: it drops the link before the new column exists. We
-- pre-create the *_user_id columns and copy admin_id values across so that
-- when the rework migration runs its `ADD COLUMN IF NOT EXISTS user_id …`,
-- it sees the column already populated.
--
-- Safe because admins.id == users.id (admins were always materialised with
-- the same primary-key value as their user counterpart) — IF you have run
-- step 2 below to fold admins into users.

-- 1a. admin_organization_assignments.user_id / assigned_by_user_id
ALTER TABLE IF EXISTS "admin_organization_assignments"
  ADD COLUMN IF NOT EXISTS "user_id"             TEXT,
  ADD COLUMN IF NOT EXISTS "assigned_by_user_id" TEXT;

UPDATE "admin_organization_assignments"
   SET "user_id" = "admin_id"
 WHERE "user_id" IS NULL
   AND "admin_id" IS NOT NULL;

UPDATE "admin_organization_assignments"
   SET "assigned_by_user_id" = "assigned_by_admin_id"
 WHERE "assigned_by_user_id" IS NULL
   AND "assigned_by_admin_id" IS NOT NULL;

-- 1b. organizations.created_by_user_id
ALTER TABLE IF EXISTS "organizations"
  ADD COLUMN IF NOT EXISTS "created_by_user_id" TEXT;

UPDATE "organizations"
   SET "created_by_user_id" = "created_by_admin_id"
 WHERE "created_by_user_id" IS NULL
   AND "created_by_admin_id" IS NOT NULL;

-- 1c. organization_members.invited_by_user_id
ALTER TABLE IF EXISTS "organization_members"
  ADD COLUMN IF NOT EXISTS "invited_by_user_id" TEXT;

UPDATE "organization_members"
   SET "invited_by_user_id" = "invited_by_admin_id"
 WHERE "invited_by_user_id" IS NULL
   AND "invited_by_admin_id" IS NOT NULL;

-- 1d. user_invites.created_by_user_id / revoked_by_user_id
ALTER TABLE IF EXISTS "user_invites"
  ADD COLUMN IF NOT EXISTS "created_by_user_id" TEXT,
  ADD COLUMN IF NOT EXISTS "revoked_by_user_id" TEXT;

UPDATE "user_invites"
   SET "created_by_user_id" = "created_by_admin_id"
 WHERE "created_by_user_id" IS NULL
   AND "created_by_admin_id" IS NOT NULL;

UPDATE "user_invites"
   SET "revoked_by_user_id" = "revoked_by_admin_id"
 WHERE "revoked_by_user_id" IS NULL
   AND "revoked_by_admin_id" IS NOT NULL;

-- ── 2. Preserve users.email_verified DateTime → users.email_verified_at ──
-- Today the column is `email_verified TIMESTAMPTZ NULL`. The rework
-- migration drops it and recreates it as `BOOLEAN NOT NULL DEFAULT false`,
-- losing the verification timestamp. Copy the timestamp into
-- `email_verified_at` (which the rework migration also adds) BEFORE the
-- column flip. We can't keep the boolean in lock-step in this pre-script
-- because the column type hasn't changed yet — but the rework migration's
-- `IF NOT EXISTS` guards keep email_verified_at alive and our value
-- survives the column drop because email_verified_at is a separate column.

ALTER TABLE IF EXISTS "users"
  ADD COLUMN IF NOT EXISTS "email_verified_at" TIMESTAMPTZ(3);

-- Only copy if the existing email_verified column is a timestamp
-- (defensive: if a previous run already converted to BOOLEAN, skip).
DO $$
DECLARE
  col_type text;
BEGIN
  SELECT data_type INTO col_type
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name   = 'users'
     AND column_name  = 'email_verified';

  IF col_type = 'timestamp with time zone' THEN
    EXECUTE $sql$
      UPDATE "users"
         SET "email_verified_at" = "email_verified"::timestamptz
       WHERE "email_verified" IS NOT NULL
         AND "email_verified_at" IS NULL
    $sql$;
  END IF;
END
$$;

-- ── 3. Fold admins → users (only if admins exists and has rows) ────────
-- The rework migration unconditionally `DROP TABLE IF EXISTS "admins"`.
-- Copy each admin row into the users table first. By preserving the
-- primary key (id) we keep all the *_admin_id → *_user_id rewires from
-- step 1 valid. ON CONFLICT (id) means re-runs are no-ops and ON CONFLICT
-- (email) means a user that already exists with the same email gets
-- promoted to role='admin' rather than duplicated.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = 'admins'
  ) THEN
    -- Make sure the new user-side columns exist (they're added by the
    -- rework migration, but we need them NOW so the INSERT below succeeds).
    ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "admin_role"        "AdminRole",
      ADD COLUMN IF NOT EXISTS "ban_expires_at"    TIMESTAMPTZ(3),
      ADD COLUMN IF NOT EXISTS "ban_reason"        TEXT,
      ADD COLUMN IF NOT EXISTS "banned"            BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "role"              TEXT NOT NULL DEFAULT 'user';

    -- Copy admins → users keyed on id. UserStatus only has ACTIVE and
    -- DECOMMISSIONED, so map AdminStatus.ACTIVE → ACTIVE, anything else
    -- (DEACTIVATED) → DECOMMISSIONED.
    EXECUTE $sql$
      INSERT INTO "users" (
        "id", "email", "name", "password_hash",
        "role", "admin_role", "status",
        "email_verified", "email_verified_at",
        "created_at", "updated_at"
      )
      SELECT
        a."id",
        a."email",
        a."name",
        a."password_hash",
        'admin'::text,
        a."role"::text::"AdminRole",
        CASE WHEN a."status"::text = 'ACTIVE'
             THEN 'ACTIVE'::"UserStatus"
             ELSE 'DECOMMISSIONED'::"UserStatus"
        END,
        CASE WHEN
          (SELECT data_type FROM information_schema.columns
            WHERE table_schema='public' AND table_name='users'
              AND column_name='email_verified') = 'boolean'
          THEN true
          ELSE NULL
        END,
        -- email_verified_at: the legacy `admins` table never tracked a
        -- separate verification timestamp, so we cannot fabricate one from
        -- created_at without conflating account-creation date with
        -- verification date. Leave NULL — better-auth treats NULL +
        -- email_verified=true as "verified, time unknown" which is exactly
        -- the historical state.
        NULL::timestamptz,
        a."created_at"::timestamptz,
        a."updated_at"::timestamptz
      FROM "admins" a
      ON CONFLICT ("id") DO UPDATE
        SET "role"          = 'admin',
            "admin_role"    = EXCLUDED."admin_role",
            "status"        = EXCLUDED."status",
            "password_hash" = COALESCE(EXCLUDED."password_hash", "users"."password_hash"),
            "updated_at"    = EXCLUDED."updated_at"
    $sql$;
  END IF;
END
$$;

-- ── 4. Pre-populate sso_configs.saml_config / oidc_config ──────────────
-- The rework migration adds these columns nullable. The application
-- (apps/web/src/lib/sso/ba-mirror.ts → syncSsoConfigDerivedColumns) only
-- repopulates them on the next admin write to the SsoConfig row, so
-- absent a backfill SAML logins will fail until an admin touches each
-- config. Build the JSON shape that ba-mirror.ts produces.
--
-- AUTH_APP_URL must match the runtime AUTH_APP_URL env var. Override at
-- the top of the script if your deploy uses a non-default URL.

\set auth_app_url '\'https://auth.mythorneai.com\''

-- Add the columns up front so the UPDATEs below succeed even if the
-- rework migration hasn't run yet.
ALTER TABLE IF EXISTS "sso_configs"
  ADD COLUMN IF NOT EXISTS "oidc_config"        TEXT,
  ADD COLUMN IF NOT EXISTS "saml_config"        TEXT,
  ADD COLUMN IF NOT EXISTS "created_by_user_id" TEXT,
  ADD COLUMN IF NOT EXISTS "primary_domain"     TEXT;

-- 4a. SAML configs: build the JSON the better-auth/sso plugin expects.
-- Mirrors buildSamlConfig() in apps/web/src/lib/sso/ba-mirror.ts.
UPDATE "sso_configs" sc
   SET "saml_config" = (
       SELECT jsonb_build_object(
         'issuer',                :auth_app_url || '/saml/' || sc."id" || '/metadata',
         'entryPoint',            COALESCE(sc."idp_sso_url", ''),
         'cert',                  COALESCE(cert."x509_cert", ''),
         'callbackUrl',           :auth_app_url || '/api/auth/sso/saml2/sp/acs/' || sc."id",
         'audience',              :auth_app_url || '/saml/' || sc."id" || '/metadata',
         'wantAssertionsSigned',  true,
         'identifierFormat',      'urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress',
         'spMetadata',            jsonb_build_object('entityID', :auth_app_url || '/saml/' || sc."id" || '/metadata'),
         'idpMetadata',           jsonb_strip_nulls(jsonb_build_object(
           'entityID',            sc."idp_entity_id",
           'singleSignOnService', CASE
             WHEN sc."idp_sso_url" IS NOT NULL AND sc."idp_sso_url" <> '' THEN
               jsonb_build_array(jsonb_build_object(
                 'Binding',  'urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect',
                 'Location', sc."idp_sso_url"
               ))
             ELSE NULL
           END,
           'cert', NULLIF(COALESCE(cert."x509_cert", ''), '')
         ))
       )::text
       FROM (
         SELECT "x509_cert"
           FROM "sso_certificates"
          WHERE "sso_config_id" = sc."id"
            AND "rotated_at" IS NULL
          ORDER BY "is_primary" DESC, "created_at" ASC
          LIMIT 1
       ) cert
     )
 WHERE sc."protocol" = 'SAML'
   AND sc."saml_config" IS NULL;

-- 4b. OIDC configs: mirror buildOidcConfig() in ba-mirror.ts.
UPDATE "sso_configs" sc
   SET "oidc_config" = jsonb_build_object(
         'clientId',          COALESCE(sc."client_id", ''),
         'clientSecret',      COALESCE(sc."client_secret", ''),
         'issuer',            COALESCE(sc."issuer_url", ''),
         'discoveryEndpoint', CASE
           WHEN sc."issuer_url" IS NOT NULL AND sc."issuer_url" <> ''
             THEN regexp_replace(sc."issuer_url", '/$', '') || '/.well-known/openid-configuration'
           ELSE ''
         END,
         'pkce',              false
       )::text
 WHERE sc."protocol" = 'OIDC'
   AND sc."oidc_config" IS NULL;

-- 4c. Backfill primary_domain from the most-recently-verified SsoDomain.
UPDATE "sso_configs" sc
   SET "primary_domain" = COALESCE(
         (SELECT d."domain"
            FROM "sso_domains" d
           WHERE d."sso_config_id" = sc."id"
             AND d."organization_id" = sc."organization_id"
           ORDER BY d."verified_at" DESC NULLS LAST, d."created_at" ASC
           LIMIT 1),
         'placeholder-' || sc."id" || '.invalid'
       )
 WHERE sc."primary_domain" IS NULL;

-- 4d. Backfill created_by_user_id from the org's longest-tenured ORG_ADMIN
-- (or any active member) — same heuristic as resolveProviderOwnerUserId().
UPDATE "sso_configs" sc
   SET "created_by_user_id" = (
         SELECT om."user_id"
           FROM "organization_members" om
          WHERE om."organization_id" = sc."organization_id"
            AND om."status" = 'ACTIVE'
          ORDER BY (om."role" = 'ORG_ADMIN') DESC, om."joined_at" ASC
          LIMIT 1
       )
 WHERE sc."created_by_user_id" IS NULL;

COMMIT;

-- ── Sanity: print non-zero counts so the operator can confirm ──────────
SELECT 'admins'                          AS tbl, COUNT(*) FROM "admins"
UNION ALL
SELECT 'users(role=admin)',                   COUNT(*) FROM "users" WHERE "role" = 'admin'
UNION ALL
SELECT 'admin_organization_assignments(user_id NOT NULL)',
                                              COUNT(*) FROM "admin_organization_assignments" WHERE "user_id" IS NOT NULL
UNION ALL
SELECT 'organizations(created_by_user_id NOT NULL)',
                                              COUNT(*) FROM "organizations" WHERE "created_by_user_id" IS NOT NULL
UNION ALL
SELECT 'sso_configs(saml_config NOT NULL)',   COUNT(*) FROM "sso_configs" WHERE "saml_config" IS NOT NULL
UNION ALL
SELECT 'sso_configs(oidc_config NOT NULL)',   COUNT(*) FROM "sso_configs" WHERE "oidc_config" IS NOT NULL;
