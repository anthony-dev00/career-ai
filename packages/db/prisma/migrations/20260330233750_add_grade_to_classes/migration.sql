-- DropIndex
DROP INDEX "curriculum_quizzes_week_id_version_key";

-- DropIndex
DROP INDEX "curriculum_tests_week_id_version_key";

-- AlterTable
ALTER TABLE "classes" ADD COLUMN     "grade" INTEGER;
