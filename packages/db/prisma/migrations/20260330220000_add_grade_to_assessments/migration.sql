-- Step 1: Add grade column as nullable first
ALTER TABLE "curriculum_quizzes" ADD COLUMN "grade" INTEGER;
ALTER TABLE "curriculum_tests"   ADD COLUMN "grade" INTEGER;

-- Step 2: Backfill grade from the lessons in the same week.
-- For each quiz/test, find the most common grade among non-archived lessons
-- in the same week. If no lessons exist, default to 10 (the primary target grade).
UPDATE "curriculum_quizzes" q
SET "grade" = COALESCE(
  (SELECT l."grade"
   FROM "curriculum_lessons" l
   WHERE l."week_id" = q."week_id" AND l."archived_at" IS NULL
   GROUP BY l."grade"
   ORDER BY COUNT(*) DESC
   LIMIT 1),
  10
);

UPDATE "curriculum_tests" t
SET "grade" = COALESCE(
  (SELECT l."grade"
   FROM "curriculum_lessons" l
   WHERE l."week_id" = t."week_id" AND l."archived_at" IS NULL
   GROUP BY l."grade"
   ORDER BY COUNT(*) DESC
   LIMIT 1),
  10
);

-- Step 3: Make grade non-nullable now that all rows have a value
ALTER TABLE "curriculum_quizzes" ALTER COLUMN "grade" SET NOT NULL;
ALTER TABLE "curriculum_tests"   ALTER COLUMN "grade" SET NOT NULL;

-- Step 4: Drop old unique constraints
ALTER TABLE "curriculum_quizzes" DROP CONSTRAINT IF EXISTS "curriculum_quizzes_week_id_version_key";
ALTER TABLE "curriculum_tests"   DROP CONSTRAINT IF EXISTS "curriculum_tests_week_id_version_key";

-- Step 5: Create new grade-scoped unique constraints
CREATE UNIQUE INDEX "curriculum_quizzes_week_id_version_grade_key" ON "curriculum_quizzes"("week_id", "version", "grade");
CREATE UNIQUE INDEX "curriculum_tests_week_id_version_grade_key"   ON "curriculum_tests"("week_id", "version", "grade");
