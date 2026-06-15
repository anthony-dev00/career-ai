-- D1: Enforce single OWNER admin invariant at the database layer.
--
-- Background: The /api/admin/signup route enforces "first admin only" via an
-- application-level `count() === 0` check. Two concurrent requests can both
-- pass the count check (TOCTOU window) and create two OWNER admins. The only
-- existing constraint is `Admin.email` UNIQUE, which prevents the *same email*
-- from racing but allows two distinct emails to both become OWNER.
--
-- Fix: A partial unique index on `role` filtered to OWNER rows. Postgres
-- guarantees at most one row matches the predicate `role = 'OWNER'`, so any
-- second concurrent insert fails with a unique-violation (Prisma P2002) and
-- the application catches it as "Admin already exists".
--
-- Why partial: a regular UNIQUE on `role` would forbid two ADMINs/SUPPORTs
-- which is wrong — the singleton invariant only applies to OWNER.
--
-- Data fix-up: if the target database already has more than one OWNER (legacy
-- TOCTOU fallout, pre-constraint seed drift, or an operator-created extra),
-- we can't create the index without first reconciling the data. Rather than
-- punting to a runbook — which would force every deployment environment to
-- do a manual step and bake in drift between dev, staging, and prod — we
-- demote all but the oldest OWNER inline. This keeps the migration
-- forward-only and idempotent.
--
-- Tiebreak choice: ``ORDER BY created_at ASC, id ASC``. ``created_at`` is the
-- primary ordering — the original founding owner wins. ``id`` is the
-- secondary tiebreak for the rare case of two OWNER rows created in the
-- same clock-tick (cuid ids sort lexicographically by generation time, so
-- ordering is still deterministic). Without the id tiebreak, two rows with
-- identical ``created_at`` would let Postgres pick an arbitrary one, causing
-- replicas or re-runs to diverge.
--
-- Operator override: if a non-oldest OWNER must be preserved, demote the
-- older rows manually BEFORE applying this migration. The UPDATE below is a
-- no-op when only one OWNER exists.
--
-- NB: the UPDATE runs in the same transaction as the index creation, so a
-- crash between the two rolls back the demotion as well — the DB never
-- ends up in a state where the index exists but the data still violates it.

-- 1. Demote extra OWNER rows to ADMIN, keeping only the oldest.
UPDATE "admins"
SET "role" = 'ADMIN'
WHERE "role" = 'OWNER'
  AND "id" <> (
    SELECT "id" FROM "admins"
    WHERE "role" = 'OWNER'
    ORDER BY "created_at" ASC, "id" ASC
    LIMIT 1
  );

-- 2. Enforce the invariant going forward.
CREATE UNIQUE INDEX IF NOT EXISTS "admins_single_owner_unique"
  ON "admins" ("role")
  WHERE "role" = 'OWNER';
