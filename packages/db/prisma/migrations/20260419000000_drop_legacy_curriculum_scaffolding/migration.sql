-- Plan 6 (compressed): pre-launch removal of legacy curriculum scaffolding.
-- Zero users until ~2026-07-01, so no rollback / cooldown needed — drop
-- the legacy storage and rollout-flag columns directly.
--
-- SAFETY GUARD
-- ------------
-- Before dropping the legacy `instruction_content` columns, confirm
-- that every row with non-null instruction_content has been migrated
-- to the CurriculumDoc CRDT (i.e. has a non-null doc_id). The guard
-- aborts the migration with a clear error when data would be lost.
--
-- If the guard fires in production: run the backfill path to create
-- CurriculumDocs for every orphan lesson/class_lesson, then re-run
-- this migration. Backfill script was deleted in this same PR — re-
-- create it from `packages/db/src/curriculum/doc-service.ts` calling
-- `createDocWithInitialPlate` per row if this guard ever trips.

DO $$
DECLARE
  orphan_master_count bigint;
  orphan_class_count bigint;
BEGIN
  SELECT COUNT(*)
    INTO orphan_master_count
    FROM "curriculum_lessons"
    WHERE "instruction_content" IS NOT NULL AND "doc_id" IS NULL;

  SELECT COUNT(*)
    INTO orphan_class_count
    FROM "class_curriculum_lessons"
    WHERE "instruction_content" IS NOT NULL AND "doc_id" IS NULL;

  IF orphan_master_count > 0 OR orphan_class_count > 0 THEN
    RAISE EXCEPTION
      'Refusing to drop instruction_content: % master and % class lesson rows still carry legacy content without a CurriculumDoc. Backfill first.',
      orphan_master_count, orphan_class_count;
  END IF;
END$$;

-- AlterTable
ALTER TABLE "curriculum_lessons" DROP COLUMN "instruction_content";

-- AlterTable
ALTER TABLE "class_curriculum_lessons" DROP COLUMN "instruction_content";

-- AlterTable
ALTER TABLE "organizations" DROP COLUMN "curriculum_docs_enabled_at";
