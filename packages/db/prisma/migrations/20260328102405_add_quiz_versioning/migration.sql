/*
  Warnings:

  - A unique constraint covering the columns `[week_id,version]` on the table `curriculum_quizzes` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[week_id,version]` on the table `curriculum_tests` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "curriculum_quizzes_week_id_key";

-- DropIndex
DROP INDEX "curriculum_tests_week_id_key";

-- AlterTable
ALTER TABLE "curriculum_quizzes" ADD COLUMN     "is_default" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "curriculum_tests" ADD COLUMN     "is_default" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_quizzes_week_id_version_key" ON "curriculum_quizzes"("week_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_tests_week_id_version_key" ON "curriculum_tests"("week_id", "version");
