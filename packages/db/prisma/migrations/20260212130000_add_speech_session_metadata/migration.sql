-- AlterTable
ALTER TABLE "coaching_sessions"
  ADD COLUMN "script" TEXT,
  ADD COLUMN "cluster" TEXT,
  ADD COLUMN "job_role" TEXT,
  ADD COLUMN "started" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "transcript" TEXT;

-- Backfill started sessions for historical records
UPDATE "coaching_sessions" AS cs
SET "started" = true
WHERE cs."ended_at" IS NOT NULL
   OR EXISTS (
      SELECT 1
      FROM "coaching_analysis_data" cad
      WHERE cad."session_id" = cs."id"
   );
