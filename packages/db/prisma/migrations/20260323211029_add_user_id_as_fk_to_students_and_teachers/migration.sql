/*
  Warnings:

  - A unique constraint covering the columns `[class_week_id,source_lesson_id]` on the table `class_curriculum_lessons` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[class_week_id,order]` on the table `class_curriculum_lessons` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[class_curriculum_id,source_unit_id]` on the table `class_curriculum_units` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[class_curriculum_id,order]` on the table `class_curriculum_units` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[class_unit_id,source_week_id]` on the table `class_curriculum_weeks` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[class_unit_id,order]` on the table `class_curriculum_weeks` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[week_id,order]` on the table `curriculum_lessons` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[template_id,order]` on the table `curriculum_units` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[unit_id,week_number]` on the table `curriculum_weeks` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[unit_id,order]` on the table `curriculum_weeks` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[user_id,class_test_id,attempt_number]` on the table `student_test_submissions` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "class_curriculum_lessons_class_week_id_source_lesson_id_key" ON "class_curriculum_lessons"("class_week_id", "source_lesson_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_curriculum_lessons_class_week_id_order_key" ON "class_curriculum_lessons"("class_week_id", "order");

-- CreateIndex
CREATE UNIQUE INDEX "class_curriculum_units_class_curriculum_id_source_unit_id_key" ON "class_curriculum_units"("class_curriculum_id", "source_unit_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_curriculum_units_class_curriculum_id_order_key" ON "class_curriculum_units"("class_curriculum_id", "order");

-- CreateIndex
CREATE UNIQUE INDEX "class_curriculum_weeks_class_unit_id_source_week_id_key" ON "class_curriculum_weeks"("class_unit_id", "source_week_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_curriculum_weeks_class_unit_id_order_key" ON "class_curriculum_weeks"("class_unit_id", "order");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_lessons_week_id_order_key" ON "curriculum_lessons"("week_id", "order");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_units_template_id_order_key" ON "curriculum_units"("template_id", "order");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_weeks_unit_id_week_number_key" ON "curriculum_weeks"("unit_id", "week_number");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_weeks_unit_id_order_key" ON "curriculum_weeks"("unit_id", "order");

-- CreateIndex
CREATE UNIQUE INDEX "student_test_submissions_user_id_class_test_id_attempt_numb_key" ON "student_test_submissions"("user_id", "class_test_id", "attempt_number");
