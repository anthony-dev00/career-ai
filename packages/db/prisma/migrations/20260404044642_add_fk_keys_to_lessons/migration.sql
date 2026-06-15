/*
  Warnings:

  - A unique constraint covering the columns `[lesson_progress_id,tool_type,speech_session_id]` on the table `lesson_tool_sessions` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "lesson_tool_sessions_lesson_progress_id_tool_type_speech_se_key" ON "lesson_tool_sessions"("lesson_progress_id", "tool_type", "speech_session_id");
