/*
  Warnings:

  - You are about to drop the `coaching_analysis_data` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `coaching_session_transcripts` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `coaching_sessions` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "coaching_analysis_data" DROP CONSTRAINT "coaching_analysis_data_session_id_fkey";

-- DropForeignKey
ALTER TABLE "coaching_session_transcripts" DROP CONSTRAINT "coaching_session_transcripts_session_id_fkey";

-- DropForeignKey
ALTER TABLE "coaching_sessions" DROP CONSTRAINT "coaching_sessions_organization_id_fkey";

-- DropForeignKey
ALTER TABLE "coaching_sessions" DROP CONSTRAINT "coaching_sessions_user_id_fkey";

-- DropTable
DROP TABLE "coaching_analysis_data";

-- DropTable
DROP TABLE "coaching_session_transcripts";

-- DropTable
DROP TABLE "coaching_sessions";

-- CreateTable
CREATE TABLE "speech_coach_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,
    "audio_file_url" TEXT,
    "audio_file_key" TEXT,
    "transcript_file_url" TEXT,
    "transcript_file_key" TEXT,
    "script" TEXT,
    "cluster" TEXT,
    "job_role" TEXT,
    "started" BOOLEAN NOT NULL DEFAULT false,
    "transcript" TEXT,
    "duration" INTEGER,
    "title" TEXT,
    "summary" TEXT,
    "audio_format" TEXT,
    "audio_size" INTEGER,
    "sample_rate" INTEGER,

    CONSTRAINT "speech_coach_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "speech_coach_session_transcripts" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "transcript" TEXT,
    "transcript_data" JSONB,
    "is_final" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "speech_coach_session_transcripts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "speech_coach_analysis_data" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "analysis_data" JSONB NOT NULL,
    "progress_stage" TEXT,
    "progress_percent" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "speech_coach_analysis_data_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "speech_coach_sessions_organization_id_idx" ON "speech_coach_sessions"("organization_id");

-- CreateIndex
CREATE INDEX "speech_coach_session_transcripts_session_id_created_at_idx" ON "speech_coach_session_transcripts"("session_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "speech_coach_session_transcripts_session_id_version_key" ON "speech_coach_session_transcripts"("session_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "speech_coach_analysis_data_session_id_key" ON "speech_coach_analysis_data"("session_id");

-- AddForeignKey
ALTER TABLE "speech_coach_sessions" ADD CONSTRAINT "speech_coach_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "speech_coach_sessions" ADD CONSTRAINT "speech_coach_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "speech_coach_session_transcripts" ADD CONSTRAINT "speech_coach_session_transcripts_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "speech_coach_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "speech_coach_analysis_data" ADD CONSTRAINT "speech_coach_analysis_data_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "speech_coach_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
