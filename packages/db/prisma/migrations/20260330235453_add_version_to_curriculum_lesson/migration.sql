-- AlterTable: add version column with default 1
ALTER TABLE "curriculum_lessons" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

-- DropIndex: remove old unique constraint
DROP INDEX IF EXISTS "curriculum_lessons_week_id_order_grade_key";

-- CreateIndex: new unique constraint including version
CREATE UNIQUE INDEX "curriculum_lessons_week_id_order_grade_version_key" ON "curriculum_lessons"("week_id", "order", "grade", "version");
