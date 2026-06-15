-- CreateEnum
CREATE TYPE "InteractionTurnScoreStatus" AS ENUM ('queued', 'running', 'completed', 'failed');

-- AlterTable
ALTER TABLE "interaction_conversation_turns"
ADD COLUMN "transcript_words_key" TEXT,
ADD COLUMN "transcript_words_sha256" TEXT;

-- CreateTable
CREATE TABLE "interaction_turn_scores" (
    "id" TEXT NOT NULL,
    "scene_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "turn_id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "status" "InteractionTurnScoreStatus" NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "llm_score" DOUBLE PRECISION,
    "audio_score" DOUBLE PRECISION,
    "final_score" DOUBLE PRECISION,
    "rationale" TEXT,
    "focus_objectives" JSONB,
    "suggestions" JSONB,
    "objective_context" JSONB,
    "audio_analysis" JSONB,
    "error" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interaction_turn_scores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "interaction_turn_scores_turn_id_key" ON "interaction_turn_scores"("turn_id");
CREATE INDEX "interaction_turn_scores_scene_id_user_id_sequence_idx" ON "interaction_turn_scores"("scene_id", "user_id", "sequence");
CREATE INDEX "interaction_turn_scores_conversation_id_idx" ON "interaction_turn_scores"("conversation_id");
CREATE INDEX "interaction_turn_scores_user_id_idx" ON "interaction_turn_scores"("user_id");
CREATE INDEX "interaction_turn_scores_status_idx" ON "interaction_turn_scores"("status");

-- AddForeignKey
ALTER TABLE "interaction_turn_scores" ADD CONSTRAINT "interaction_turn_scores_scene_id_fkey"
FOREIGN KEY ("scene_id") REFERENCES "simulation_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "interaction_turn_scores" ADD CONSTRAINT "interaction_turn_scores_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "interaction_turn_scores" ADD CONSTRAINT "interaction_turn_scores_conversation_id_fkey"
FOREIGN KEY ("conversation_id") REFERENCES "interaction_conversation_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "interaction_turn_scores" ADD CONSTRAINT "interaction_turn_scores_turn_id_fkey"
FOREIGN KEY ("turn_id") REFERENCES "interaction_conversation_turns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- DropTable
DROP TABLE "interaction_audio_scores";
DROP TABLE "interaction_transcript_scores";
DROP TABLE "interaction_score_progress";

-- DropEnum
DROP TYPE "InteractionAudioScoreStatus";
DROP TYPE "InteractionTranscriptScoreStatus";
DROP TYPE "InteractionScoreStage";
DROP TYPE "InteractionScoreStatus";
