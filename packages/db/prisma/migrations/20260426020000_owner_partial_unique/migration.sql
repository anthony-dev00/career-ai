-- Single-OWNER invariant on the unified `users` table.
--
-- Background. After the better-auth rework, admins are User rows with
-- role="admin" and adminRole set. The OWNER sub-role must be a singleton
-- (the founding admin), but Prisma can't model a partial unique index
-- natively — it's a PostgreSQL feature with a WHERE predicate.
--
-- Code path that depends on this index:
--   apps/web/src/app/api/admin/signup/route.ts catches Prisma error code
--   P2002 with target `users_admin_role_owner_unique` and converts it to
--   a 403 "Admin already exists". Without the index, two concurrent
--   admin-signup requests can both pass the application-level
--   `count() === 0` check and create two OWNER admins — silent invariant
--   violation.
--
-- Tiebreak rationale (mirrors `admins_single_owner_unique`):
--   ORDER BY created_at ASC, id ASC — original founder wins on clock-tick
--   collisions; cuid ids sort lexicographically by generation time so the
--   tiebreak stays deterministic across replicas / re-runs.
--
-- Operator override: if a non-oldest OWNER must be preserved, demote the
-- older row(s) manually BEFORE applying this migration. The UPDATE below
-- is a no-op when only one OWNER exists (or zero, on a pre-bootstrap DB).

-- 1. Demote extra OWNER User rows to ADMIN, keeping only the oldest.
UPDATE "users"
SET "admin_role" = 'ADMIN'
WHERE "admin_role" = 'OWNER'
  AND "id" <> (
    SELECT "id" FROM "users"
    WHERE "admin_role" = 'OWNER'
    ORDER BY "created_at" ASC, "id" ASC
    LIMIT 1
  );

-- 2. Enforce the invariant going forward.
CREATE UNIQUE INDEX IF NOT EXISTS "users_admin_role_owner_unique"
  ON "users" ("admin_role")
  WHERE "admin_role" = 'OWNER';
