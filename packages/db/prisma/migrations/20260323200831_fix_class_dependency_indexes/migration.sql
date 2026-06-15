-- CreateIndex
CREATE INDEX "class_curricula_template_id_idx" ON "class_curricula"("template_id");

-- CreateIndex
CREATE INDEX "class_curriculum_questions_class_quiz_id_idx" ON "class_curriculum_questions"("class_quiz_id");

-- CreateIndex
CREATE INDEX "class_curriculum_questions_class_test_id_idx" ON "class_curriculum_questions"("class_test_id");

-- CreateIndex
CREATE INDEX "class_enrollments_student_id_idx" ON "class_enrollments"("student_id");

-- CreateIndex
CREATE INDEX "classes_organization_id_idx" ON "classes"("organization_id");

-- CreateIndex
CREATE INDEX "classes_teacher_id_idx" ON "classes"("teacher_id");

-- CreateIndex
CREATE INDEX "student_lesson_progress_class_id_idx" ON "student_lesson_progress"("class_id");

-- CreateIndex
CREATE INDEX "student_quiz_submissions_user_id_idx" ON "student_quiz_submissions"("user_id");

-- CreateIndex
CREATE INDEX "student_quiz_submissions_class_id_idx" ON "student_quiz_submissions"("class_id");

-- CreateIndex
CREATE INDEX "student_test_submissions_user_id_idx" ON "student_test_submissions"("user_id");

-- CreateIndex
CREATE INDEX "student_test_submissions_class_id_idx" ON "student_test_submissions"("class_id");

-- AddForeignKey
ALTER TABLE "class_curriculum_units" ADD CONSTRAINT "class_curriculum_units_source_unit_id_fkey" FOREIGN KEY ("source_unit_id") REFERENCES "curriculum_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_weeks" ADD CONSTRAINT "class_curriculum_weeks_source_week_id_fkey" FOREIGN KEY ("source_week_id") REFERENCES "curriculum_weeks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_lesson_progress" ADD CONSTRAINT "student_lesson_progress_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_quiz_submissions" ADD CONSTRAINT "student_quiz_submissions_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_test_submissions" ADD CONSTRAINT "student_test_submissions_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
