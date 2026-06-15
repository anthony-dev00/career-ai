-- DropIndex
DROP INDEX "student_lesson_workspaces_student_id_lesson_progress_id_key";

-- CreateIndex
CREATE INDEX "lesson_tool_sessions_lesson_progress_id_idx" ON "lesson_tool_sessions"("lesson_progress_id");

-- CreateIndex
CREATE INDEX "student_lesson_workspaces_student_id_idx" ON "student_lesson_workspaces"("student_id");

-- AddForeignKey
ALTER TABLE "peer_review_assignments" ADD CONSTRAINT "peer_review_assignments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "peer_review_assignments" ADD CONSTRAINT "peer_review_assignments_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "class_curriculum_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
