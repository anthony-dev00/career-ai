-- AlterTable
ALTER TABLE "speech_coach_sessions" ADD COLUMN "presentation_mode" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "speech_coach_sessions" ADD COLUMN "slide_file_key" TEXT;
