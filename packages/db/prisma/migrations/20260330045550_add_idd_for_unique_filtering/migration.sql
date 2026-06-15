/*
  Warnings:

  - A unique constraint covering the columns `[family_slug,days_per_week,idd_mode]` on the table `curriculum_templates` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "curriculum_templates_family_slug_days_per_week_key";

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_templates_family_slug_days_per_week_idd_mode_key" ON "curriculum_templates"("family_slug", "days_per_week", "idd_mode");
