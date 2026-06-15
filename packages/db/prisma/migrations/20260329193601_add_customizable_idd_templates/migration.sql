-- AlterTable: Add new columns to curriculum_lessons
ALTER TABLE "curriculum_lessons" ADD COLUMN     "archived_at" TIMESTAMP(3);

-- AlterTable: Add new columns to curriculum_templates
ALTER TABLE "curriculum_templates" ADD COLUMN     "days_per_week" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "family_slug" TEXT NOT NULL DEFAULT '36-weeks',
ADD COLUMN     "idd_mode" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: Add new column to curriculum_tests
ALTER TABLE "curriculum_tests" ADD COLUMN     "time_limit_minutes" INTEGER;

-- Fix existing rows: set distinct familySlug values so the unique constraint can be created
-- The 52-week template gets its own family slug
UPDATE "curriculum_templates" SET "family_slug" = '52-weeks' WHERE "slug" LIKE '52-week%';
-- The 36-week template keeps the default '36-weeks'

-- CreateIndex: Now safe because each row has a unique (family_slug, days_per_week) combo
CREATE UNIQUE INDEX "curriculum_templates_family_slug_days_per_week_key" ON "curriculum_templates"("family_slug", "days_per_week");
