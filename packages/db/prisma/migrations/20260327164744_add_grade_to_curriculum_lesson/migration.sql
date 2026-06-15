/*
  Warnings:

  - A unique constraint covering the columns `[week_id,order,grade]` on the table `curriculum_lessons` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "curriculum_lessons_week_id_order_key";

-- AlterTable
ALTER TABLE "curriculum_lessons" ADD COLUMN     "grade" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_lessons_week_id_order_grade_key" ON "curriculum_lessons"("week_id", "order", "grade");
