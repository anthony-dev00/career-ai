-- AlterEnum
ALTER TYPE "CurriculumModelType" ADD VALUE 'FOUR_WEEK' BEFORE 'SIX_WEEK';

-- AlterTable: add optional image fields to curriculum questions (quiz + test)
ALTER TABLE "curriculum_questions"
  ADD COLUMN "image_url" TEXT,
  ADD COLUMN "image_description" TEXT;

-- AlterTable: mirror image fields on class-scoped question copies
ALTER TABLE "class_curriculum_questions"
  ADD COLUMN "image_url" TEXT,
  ADD COLUMN "image_description" TEXT;
