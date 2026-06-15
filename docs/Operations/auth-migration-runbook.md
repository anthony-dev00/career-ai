# Better-Auth Migration — Production Deployment Runbook

**Migration:** `packages/db/prisma/migrations/20260425000000_better_auth_rework/migration.sql` (396 lines)
**Branch:** `sirshak/THO-266/migrate-auth`
**Audience:** Operator deploying the better-auth cutover to production.
**Author intent:** This document is authoritative — copy/paste from it.

The migration is consolidated and self-describes itself as "pre-launch
(zero rows in any auth-owned table)". This runbook tells you how to
deploy it to a database that **may** have rows. Read every section before
acting.

---

## 0. Audit summary — what the migration does

The migration touches roughly 50 SQL operations. Categorised by the
production-data risk:

### A — Non-destructive (safe regardless of data)

- `CREATE TABLE IF NOT EXISTS` for: `sessions`, `accounts`,
  `verifications`, `jwks`, `invitations`, `scim_providers`.
- `CREATE INDEX IF NOT EXISTS` on the new tables and on
  `sso_configs`, `cv_analysis_sessions`, `admin_organization_assignments`.
- `ALTER TABLE … ADD COLUMN IF NOT EXISTS` on `users`
  (`admin_role`, `ban_expires_at`, `ban_reason`, `banned`,
  `email_verified_at`, `role`), on `sso_configs` (`oidc_config`,
  `saml_config`, `created_by_user_id`, `primary_domain`), and on
  `organizations.metadata`.
- `ALTER TABLE IF EXISTS … RENAME TO` for the legacy `ba_*` tables and
  their indexes. No-ops on a DB that never went through `prisma db push`.
- `DROP CONSTRAINT IF EXISTS` followed by `ADD CONSTRAINT` for the rewired
  FKs. Fail-fast on FK violations — never drops data.

### B — Destructive of EXISTING ROWS in target tables

The following operations destroy data without a recoverable copy unless
the pre-migration script (§2.3 Path B) has run first:

| # | Operation | Tables/columns | What is lost without the pre-script |
|---|---|---|---|
| B1 | `DROP TABLE IF EXISTS "admins"` | `admins` | Every admin row (id, email, name, password_hash, role, status, timestamps). |
| B2 | `DROP TABLE IF EXISTS "admin_invites"` | `admin_invites` | Every pending and consumed admin invite. **No recovery path** — admin invites are not folded into `user_invites`; the invite flow is fully replaced by Better-Auth. Consumers must re-invite admins post-cutover. |
| B3 | `DROP TABLE IF EXISTS "scim_configs"` / `scim_groups` / `scim_group_members` | legacy SCIM tables | Per-organisation SCIM tokens, group mappings, group memberships. Replaced by `scim_providers` (one row per provider) — manual re-pair is required. |
| B4 | `DROP TABLE IF EXISTS "ba_sso_providers"` | `ba_sso_providers` | A short-lived shadow table; rows are derived state and can be regenerated from `sso_configs` once the rework migration adds `oidc_config`/`saml_config`. |
| B5 | `DROP COLUMN IF EXISTS "email_verified"` then `ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT false` on `users` | `users.email_verified` (DateTime) | Per-user verification timestamp. The new schema keeps timestamps in `email_verified_at` (nullable) — pre-script preserves the timestamp; the boolean defaults to `false` after the column flip and must be backfilled (`UPDATE users SET email_verified = true WHERE email_verified_at IS NOT NULL`). |
| B6 | `DROP TYPE "SsoAuditEvent_old"` after rebuilding `SsoAuditEvent` | `SsoAuditEvent` enum | Drops `SLO_INITIATED` / `SLO_COMPLETED` enum values. The `ALTER TABLE … USING event::text::SsoAuditEvent` cast will **fail-fast** if any `sso_audit_logs` row already references either dropped value. |

### C — Destructive of FK INTEGRITY but recoverable via the pre-script

| # | Operation | Tables/columns | Recovery path |
|---|---|---|---|
| C1 | `DROP COLUMN admin_id, ADD COLUMN user_id NOT NULL` on `admin_organization_assignments` | `admin_id` → `user_id` | Pre-script step 1a copies `admin_id` → `user_id`. Identifiers match because admins.id == users.id once admins are folded. |
| C2 | `DROP COLUMN assigned_by_admin_id, ADD COLUMN assigned_by_user_id` on `admin_organization_assignments` | same | Pre-script step 1a. |
| C3 | `DROP COLUMN created_by_admin_id, ADD COLUMN created_by_user_id` on `organizations` | same | Pre-script step 1b. |
| C4 | `DROP COLUMN invited_by_admin_id, ADD COLUMN invited_by_user_id` on `organization_members` | same | Pre-script step 1c. |
| C5 | `DROP COLUMN created_by_admin_id / revoked_by_admin_id` on `user_invites` | same | Pre-script step 1d. |

The `ADD COLUMN user_id NOT NULL` on `admin_organization_assignments`
will fail mid-migration if there is at least one row and the pre-script
has not run, because there is no default and `IF NOT EXISTS` only guards
column creation, not the `NOT NULL` constraint.

### Operations the runbook cannot safely handle

- **B2 (`admin_invites` drop)** — there is no destination table for
  pending admin-invite rows. If you have unconsumed admin invites, capture
  them via `pg_dump` (the §2.2 backup covers this) and re-issue
  invites post-cutover. The runbook does not attempt a column-by-column
  port because the invite flow has changed materially (better-auth's
  `invitations` row shape differs).
- **B3 (legacy SCIM tables)** — same shape mismatch. `scim_providers`
  has `provider_id`/`scim_token` keyed by user/organization; the legacy
  per-config groups/members are not portable. Re-pair the IdP after
  cutover.

If your prod DB has rows in any of the above and the loss is unacceptable,
**STOP** and request engineering re-design the migration with a port path.

---

## 1. Pre-flight check

SSH into a host that can read the production DB. Run:

```sql
SELECT 'admins' AS tbl, COUNT(*) FROM admins
UNION ALL SELECT 'admin_invites', COUNT(*) FROM admin_invites
UNION ALL SELECT 'admin_organization_assignments', COUNT(*) FROM admin_organization_assignments
UNION ALL SELECT 'sso_configs', COUNT(*) FROM sso_configs
UNION ALL SELECT 'sso_certificates', COUNT(*) FROM sso_certificates
UNION ALL SELECT 'sso_role_mappings', COUNT(*) FROM sso_role_mappings
UNION ALL SELECT 'scim_configs', COUNT(*) FROM scim_configs
UNION ALL SELECT 'users', COUNT(*) FROM users
UNION ALL SELECT 'organizations', COUNT(*) FROM organizations;
```

Decision tree:

| State | Path |
|---|---|
| **All zero** | Proceed to §2.2 backup, then §2.3 Path A. |
| `admins`, `admin_invites`, or `sso_configs` non-zero | Proceed to §2.2 backup, then §2.3 Path B. |
| `users` non-zero with rows that are NOT also in `admins` (real end-users) | **STOP.** This runbook does not cover live-user cutover. Engage engineering to scope a zero-downtime plan with feature flags / dual-write. |
| Pre-flight query errors with `relation "admins" does not exist` | The migration has already partially or fully run — go to §3 verification and stop. |

You can also check directly: `SELECT COUNT(*) FROM admins WHERE id NOT IN (SELECT id FROM users);` — if zero, the admins set is a strict subset of users by id, which is the assumption the pre-script relies on.

### 1.1 Admin/user email-collision check

The pre-script (§2.3 Path B) folds rows from `admins` into `users` keyed by
`id`. If an `admins` row shares its `email` with a different `users` row
(`u.id <> a.id`), the unique-on-email constraint on the new `users` table
will reject the upsert mid-migration. This is rare pre-launch but cheap to
rule out — run this BEFORE applying the pre-migration script:

```sql
-- Check for admin/user email collisions that would break the migration
SELECT a.id AS admin_id, a.email, u.id AS user_id
FROM admins a
JOIN users u ON u.email = a.email
WHERE u.id <> a.id;
```

If the query returns zero rows, proceed to §2. If it returns any rows,
**STOP** and pick one of the remediations below before re-running the
query and proceeding:

- **Reassign:** update `admins.email` to a temporary value
  (e.g., `<original>+migrate@thorneai.com`) so the unique constraint is
  satisfied at migration time. Run the migration. Then merge the user
  accounts manually post-cutover (point the user-side rows at the now-folded
  admin id, restore the original email, delete the duplicate).
- **Delete the duplicate user:**
  `DELETE FROM users WHERE id = <user_id>` — only safe if the user has no
  associated data. Verify with FK references first (memberships, invites,
  SSO identities, credit wallets, sessions, etc.). When in doubt, prefer
  the reassign path.
- **Skip the colliding admin in the pre-migration script:** modify the
  pre-script's admins → users fold to add
  `WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.email = admins.email AND u.id <> admins.id)`
  so colliding admins are skipped during the fold. Re-create those admins
  manually post-migration via the admin-invite flow. Document each skipped
  admin in the change-management ticket.

Whichever path you take, re-run the collision query and confirm zero rows
before moving on.

---

## 2. Deployment

### 2.1 Prerequisite

Confirm:

- A clean checkout of `sirshak/THO-266/migrate-auth` is available on the
  deploy host.
- `pnpm prisma migrate deploy --help` works in `packages/db`.
- `$PROD_DATABASE_URL` points at the prod DB and the credential has
  superuser-ish privileges (CREATE/DROP TABLE, CREATE TYPE, ALTER TYPE).

### 2.2 Backup (always run)

```bash
pg_dump $PROD_DATABASE_URL > backup-$(date +%Y%m%d-%H%M%S).sql
```

Upload the resulting `.sql` to durable storage (S3 / R2) immediately. The
backup is the single rollback artefact for §2.5.

### 2.3 Apply the migration

#### Path A — empty auth tables

```bash
# from a checkout of sirshak/THO-266/migrate-auth
cd packages/db
DATABASE_URL=$PROD_DATABASE_URL pnpm prisma migrate deploy
```

`prisma migrate deploy` is the production-safe runner: it never resets,
never prompts, and applies pending migrations sequentially. It refuses to
run if a previous migration was rolled back or modified — that's the
desired behaviour.

Skip to §2.4.

#### Path B — non-empty auth tables

Run the consolidated pre-migration script first:

```bash
psql $PROD_DATABASE_URL \
  -v ON_ERROR_STOP=1 \
  -f scripts/operations/2026-04-25-better-auth-pre-migration.sql
```

The script is **idempotent** (every step uses `IF EXISTS` /
`IF NOT EXISTS` / `WHERE … IS NULL` / `ON CONFLICT`). Re-running on a
DB that already had it applied is a no-op.

What the pre-script handles:

- **C1–C5** — copies every `*_admin_id` value into the new `*_user_id`
  column on `admin_organization_assignments`, `organizations`,
  `organization_members`, and `user_invites`.
- **B1** — folds rows from `admins` into `users`, keyed on `id` (preserving
  the FK target), promoting them to `role='admin'` with the original
  `AdminRole` carried in `admin_role`.
- **B5 (timestamp half)** — copies `users.email_verified` (DateTime)
  values into `users.email_verified_at` (DateTime) before the rework
  migration drops the column. After the rework migration runs you should
  follow up with `UPDATE users SET email_verified = true WHERE email_verified_at IS NOT NULL`.
- **SsoConfig backfill** — populates `oidc_config`, `saml_config`,
  `primary_domain`, `created_by_user_id` on every existing `sso_configs`
  row using the same JSON shape `apps/web/src/lib/sso/ba-mirror.ts`
  computes (`buildSamlConfig` / `buildOidcConfig`).

What the pre-script does **not** handle (see §0 Category B / "cannot
safely handle"):

- `admin_invites` — no port path.
- legacy SCIM tables — schema mismatch with `scim_providers`.
- `sso_audit_logs` rows referencing `SLO_INITIATED` / `SLO_COMPLETED` —
  the rework migration's `ALTER TABLE … USING event::text::SsoAuditEvent`
  will fail. If pre-flight finds any, run
  `DELETE FROM sso_audit_logs WHERE event::text IN ('SLO_INITIATED', 'SLO_COMPLETED')`
  (or update them to `SSO_LOGOUT`) before §2.3.

If the pre-script reports unexpected counts, **STOP** and review.

If `AUTH_APP_URL` in production is not `https://auth.thorneai.com`, edit
the `\set auth_app_url` line at the top of the pre-script before running.

After the pre-script succeeds, run the migration:

```bash
cd packages/db
DATABASE_URL=$PROD_DATABASE_URL pnpm prisma migrate deploy
```

Then run the email_verified boolean backfill (B5 second half) — see §2.4.

### 2.4 Post-deploy verification

Run these read-only queries. None mutates state.

```sql
-- Admins folded into users
SELECT COUNT(*) AS admin_users FROM users WHERE role = 'admin';
-- Should be > 0 if there were admins, 0 if pre-launch.

-- Better-auth tables exist
SELECT table_name FROM information_schema.tables
 WHERE table_schema = 'public'
   AND table_name IN ('sessions','accounts','verifications','jwks','invitations','scim_providers')
 ORDER BY table_name;
-- Should return all 6 rows.

-- ba_* tables gone
SELECT table_name FROM information_schema.tables
 WHERE table_schema = 'public' AND table_name LIKE 'ba\_%' ESCAPE '\';
-- Should return 0 rows.

-- Legacy admin / SCIM / shadow tables gone
SELECT table_name FROM information_schema.tables
 WHERE table_schema = 'public'
   AND table_name IN (
     'admins','admin_invites',
     'scim_configs','scim_groups','scim_group_members',
     'ba_sso_providers'
   );
-- Should return 0 rows.

-- FK integrity (no orphans)
SELECT COUNT(*) AS orphans FROM organization_members
 WHERE invited_by_user_id IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = organization_members.invited_by_user_id);
-- Should be 0.

SELECT COUNT(*) AS orphans FROM admin_organization_assignments
 WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = admin_organization_assignments.user_id);
-- Should be 0.

SELECT COUNT(*) AS orphans FROM organizations
 WHERE created_by_user_id IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = organizations.created_by_user_id);
-- Should be 0.

-- New SsoAuditEvent enum doesn't contain SLO values
SELECT enumlabel FROM pg_enum
 WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'SsoAuditEvent')
   AND enumlabel IN ('SLO_INITIATED','SLO_COMPLETED');
-- Should return 0 rows.

-- New columns on sso_configs are populated for non-empty rows
SELECT
  protocol,
  COUNT(*) FILTER (WHERE saml_config IS NOT NULL) AS with_saml_json,
  COUNT(*) FILTER (WHERE oidc_config IS NOT NULL) AS with_oidc_json,
  COUNT(*) FILTER (WHERE primary_domain IS NOT NULL) AS with_primary_domain,
  COUNT(*) AS total
FROM sso_configs
GROUP BY protocol;
-- For each protocol row count, the matching JSON column should equal total.
```

If you ran Path B and had `email_verified` timestamps to preserve, run:

```sql
UPDATE users SET email_verified = true
 WHERE email_verified = false
   AND email_verified_at IS NOT NULL;
```

Sanity-check by sampling 5 admin users and confirming
`(role, admin_role, status)` look right.

### 2.5 Rollback procedure

Rollback is destructive and time-sensitive. The trigger is mid-deploy
failure (e.g., `pnpm prisma migrate deploy` errors out, or §2.4
verification fails badly).

```bash
# 1. Stop new app deploys; pin running prod app to the pre-migration version.
# 2. Restore from the §2.2 backup:
psql $PROD_DATABASE_URL < backup-YYYYMMDD-HHMMSS.sql
```

Caveats:

- Rollback restores state from **before** the pre-migration script ran.
  If the pre-script ran and `prisma migrate deploy` failed, the restore
  reverts both. That is what you want — the new schema is partially
  applied and not safe to leave in place.
- `psql … < backup.sql` does not drop existing objects. To get a clean
  state you may need `DROP SCHEMA public CASCADE; CREATE SCHEMA public;`
  first — confirm with whoever owns the backup before running that.
- Sessions and accounts created in better-auth-aware traffic between
  cutover and rollback are lost. For pre-launch with zero users this is
  acceptable; document any exceptions.

### 2.6 Application deploy ordering

The migration drops legacy tables (admins, admin_invites, ba_sso_providers,
legacy SCIM) **before** the new schema is in place. Code on
`sirshak/THO-266/migrate-auth` expects the new schema. The old code
expects the legacy tables. Therefore:

**Wrong order — will 5xx running prod:**

1. Apply migration to prod DB.
2. (Old app version still up, queries `admins`, gets `relation does not exist`.)
3. Deploy new app version.

**Correct order (pre-launch, brief downtime acceptable):**

1. Stop or scale-to-zero the old app version. Public-facing routes return
   the deploy banner.
2. Run §2.2 backup.
3. Run §2.3 (Path A or Path B + pre-script + `prisma migrate deploy`).
4. Run §2.4 verification.
5. Deploy the new app version.
6. Re-enable traffic; monitor `/health` and `/api/auth/*` 4xx/5xx for
   15 minutes.

Pre-launch goal: keep total downtime under 5 minutes. The migration alone
runs in seconds on an empty DB.

A zero-downtime path (green/blue with feature flags) is **out of scope**.
The team explicitly chose against feature flags for this migration (see
`docs/Architecture/auth-architecture.md` and the `pre_launch_no_feature_flags`
working note). Pre-launch downtime is the documented tradeoff.

### 2.7 Known edge cases

These items came out of the closing review and apply to the
post-deploy state:

- **`idp_slo_url` scalar preserved, not in `samlConfig` JSON.** The
  `sso_configs.idp_slo_url` column survives but `buildSamlConfig` does
  not emit `singleLogoutService` (see comment in
  `apps/web/src/lib/sso/ba-mirror.ts`). SAML SLO is disabled at the
  ThorneAI tier. Re-enable by extending `buildSamlConfig` and re-syncing
  via `syncSsoConfigDerivedColumns`.
- **`SsoIdentity` upserts skip OIDC providers.** Only SAML providers
  receive an `SsoIdentity` mirror row. SCIM deprovision lookups via
  `(provider, providerUserId)` will not find OIDC users. If your tenant
  uses OIDC + SCIM together, plan for this gap before deploy.
- **Workspace admins managing org-scoped SCIM connections** must hold
  an `OrganizationMember` row with `role=ORG_ADMIN` for the target org.
  Bare `role='admin'` on the User is not sufficient for the org-scoped
  permission gates.

---

## 3. Final checklist

- [ ] Pre-flight queries run; counts recorded.
- [ ] §1.1 admin/user email-collision query returned zero rows
      (or the chosen remediation was applied and the query re-run).
- [ ] Path chosen and recorded (A or B).
- [ ] `pg_dump` taken and uploaded to durable storage.
- [ ] (Path B only) Pre-migration script run, sanity counts confirmed.
- [ ] `prisma migrate deploy` succeeded.
- [ ] §2.4 verification queries all returned the expected results.
- [ ] (Path B only) `email_verified` boolean backfill run.
- [ ] New app version deployed; health checks green.
- [ ] Rollback artefact (backup path + timestamp) recorded in the
      change-management ticket.

---

## 4. 2026-04-27 Audit log split + denormalization

A follow-up migration that lands as part of the same branch
(`sirshak/THO-266/migrate-auth`). It can be deployed independently of
§1–§3 — the better-auth migration only had to land first because the
audit split renames `sso_audit_logs` and updates rows the better-auth
hooks already write.

### 4.1 What the migrations do

| Migration | Purpose |
|---|---|
| `20260427000000_audit_human_readable_split` | Renames `sso_audit_logs` → `organization_audit_logs`. Adds NOT NULL denormalized columns (`category`, `action_label`, `summary`, `actor_email`, `actor_name`, `target_user_id`, `target_user_email`, `target_user_name`, `organization_name`, `correlation_id`) on **both** `organization_audit_logs` and `admin_audit_logs`. Backfills the new columns from joins on `users` / `organizations` and from the shared label map (event → `actionLabel` / `summary`). Moves any rows in `admin_audit_logs` whose action lives in the org-internal taxonomy down to `organization_audit_logs` (e.g. legacy logs that were dual-counted). |
| `20260427000001_add_sso_domain_verification_failed` | One-line follow-up adding the `SSO_DOMAIN_VERIFICATION_FAILED` enum value. Phase 7 deviation; no row mutation. |

After the split, `OrganizationAuditLog` is the single source of truth for everything that happens inside a tenant; `AdminAuditLog` holds Thorne-staff actions plus the platform-side of cross-cutting events (paired with the org-side row via shared `correlationId`). The `category`, `actionLabel`, and `summary` columns are NOT NULL on both tables — every write must go through `emitAuditEvent` / `emitAdminAuditEvent` in `apps/{auth,web}/src/lib/audit*.ts`. The custom ESLint rule `@thorneai/no-direct-audit-create` enforces this.

### 4.2 Pre-migration backup (required)

Run before `prisma migrate deploy`:

```bash
psql "$DATABASE_URL" -f scripts/operations/2026-04-27-audit-split-backup.sql
```

The script creates `admin_audit_logs_backup_20260427` as a snapshot copy of `admin_audit_logs`. It is the rollback artifact for §4.4. Record the row count (`SELECT count(*) FROM admin_audit_logs_backup_20260427;`) in the change-management ticket.

There is no equivalent backup for `sso_audit_logs` because the rename + column add never destroys rows — it only widens the schema. If something does go wrong mid-rename, restore from the §2.2 `pg_dump` taken before the better-auth deploy.

### 4.3 Apply the migration

```bash
DATABASE_URL=… pnpm --filter @thorneai/db exec prisma migrate deploy
```

Both migrations apply in a single command. The denormalization backfill is run inline in `migration.sql` and is bounded by current row counts — on any pre-launch tenant it completes in milliseconds.

### 4.4 Verification

```sql
-- new tables/columns exist with the expected NOT NULL constraints
\d+ organization_audit_logs
\d+ admin_audit_logs

-- denormalized fields populated for every backfilled row
SELECT count(*) FROM organization_audit_logs WHERE summary IS NULL;       -- expect 0
SELECT count(*) FROM organization_audit_logs WHERE action_label IS NULL;  -- expect 0
SELECT count(*) FROM admin_audit_logs WHERE summary IS NULL;              -- expect 0
SELECT count(*) FROM admin_audit_logs WHERE action_label IS NULL;         -- expect 0

-- the old table name is gone
SELECT to_regclass('public.sso_audit_logs');  -- expect NULL
```

Smoke-test from the apps:

- `GET /api/admin/audit-logs` (as `AdminRole.OWNER`) returns rows with `actionLabel`, `summary`, `actorName`.
- `GET /api/organization/audit` (as `ORG_ADMIN`) returns rows scoped to the caller's session org.
- `GET /api/admin/organizations/:id/audit` (as `AdminRole.OWNER` only) returns the org's `OrganizationAuditLog` and writes the cross-post pair (`AdminAuditLog.ORG_AUDIT_VIEWED` + `OrganizationAuditLog.ORG_AUDIT_VIEWED_BY_PLATFORM` under one `correlationId`).

### 4.5 Rollback

If the deploy fails after `prisma migrate deploy` but before the new app version is shipped, the safest path is to restore `admin_audit_logs` from the §4.2 backup and re-create `sso_audit_logs` from the renamed table:

```sql
-- 1. Drop the new humanized columns + restore admin rows
TRUNCATE TABLE "admin_audit_logs";
INSERT INTO "admin_audit_logs"
  SELECT * FROM "admin_audit_logs_backup_20260427";

-- 2. Rename organization_audit_logs back to sso_audit_logs (FK-free table,
--    no cascade churn). Drop the new NOT NULL columns afterwards.
ALTER TABLE "organization_audit_logs" RENAME TO "sso_audit_logs";
ALTER TABLE "sso_audit_logs"
  DROP COLUMN "category",
  DROP COLUMN "action_label",
  DROP COLUMN "summary",
  DROP COLUMN "actor_email",
  DROP COLUMN "actor_name",
  DROP COLUMN "target_user_id",
  DROP COLUMN "target_user_email",
  DROP COLUMN "target_user_name",
  DROP COLUMN "organization_name",
  DROP COLUMN "correlation_id";
```

Then redeploy the previous app version, which still writes via the legacy path.

A formal "down" migration is not provided because the human-readable split is intended to be one-way — the new humanized columns provide forensic value that pre-cutover queries cannot recover. Use the rollback above only if the cutover itself fails verification; otherwise roll forward.

### 4.6 Final checklist (audit-split)

- [ ] §4.2 backup script run; row count recorded.
- [ ] `prisma migrate deploy` applied both migrations cleanly.
- [ ] §4.4 verification queries returned the expected results.
- [ ] Smoke test of all three audit endpoints passed.
- [ ] Backup table (`admin_audit_logs_backup_20260427`) retained for 14 days post-deploy before a follow-up cleanup ticket drops it.
