-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'DECOMMISSIONED');

-- CreateEnum
CREATE TYPE "SelfAdvocacySessionStatus" AS ENUM ('created', 'in_progress', 'completed');

-- CreateEnum
CREATE TYPE "OrganizationMemberStatus" AS ENUM ('ACTIVE', 'INVITED');

-- CreateEnum
CREATE TYPE "CreditTransactionType" AS ENUM ('CREDIT', 'DEBIT', 'ADJUST', 'REFUND', 'TOP_UP');

-- CreateEnum
CREATE TYPE "SimulationChoiceStageMode" AS ENUM ('single', 'multi');

-- CreateEnum
CREATE TYPE "SimulationSceneType" AS ENUM ('choice', 'classify', 'interaction', 'description');

-- CreateEnum
CREATE TYPE "SimulationSceneScoreStatus" AS ENUM ('pending', 'running', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "SimulationJobPhase" AS ENUM ('idle', 'session', 'tasks', 'scenes', 'completed', 'error');

-- CreateEnum
CREATE TYPE "SimulationJobStatus" AS ENUM ('idle', 'running', 'completed', 'error');

-- CreateEnum
CREATE TYPE "InteractionScoreStage" AS ENUM ('queued', 'audio', 'transcript', 'finalized');

-- CreateEnum
CREATE TYPE "InteractionScoreStatus" AS ENUM ('pending', 'running', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "InteractionAudioScoreStatus" AS ENUM ('pending', 'processing', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "InteractionTranscriptScoreStatus" AS ENUM ('pending', 'running', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "InterviewRole" AS ENUM ('user', 'ai', 'system');

-- CreateEnum
CREATE TYPE "InterviewStatus" AS ENUM ('created', 'active', 'completed', 'errored');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "password_hash" TEXT,
    "email_verified" TIMESTAMP(3),
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "image" TEXT,
    "active_organization_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admins" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_invites" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "redeemed_at" TIMESTAMP(3),
    "user_id" TEXT,
    "created_by_admin_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "phone" TEXT,
    "location" TEXT,
    "timezone" TEXT,
    "website" TEXT,
    "linkedin_url" TEXT,
    "current_role" TEXT,
    "current_company" TEXT,
    "bio" TEXT,
    "notification_preferences" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "tokens_monthly" INTEGER NOT NULL DEFAULT 0,
    "token_start_date" TIMESTAMP(3) NOT NULL,
    "token_end_date" TIMESTAMP(3),
    "created_by_admin_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_members" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT,
    "status" "OrganizationMemberStatus" NOT NULL DEFAULT 'ACTIVE',
    "joined_at" TIMESTAMP(3),
    "invited_email" TEXT,
    "invited_by_admin_id" TEXT,

    CONSTRAINT "organization_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_wallets" (
    "id" TEXT NOT NULL,
    "scope_id" TEXT NOT NULL,
    "credits_monthly" INTEGER NOT NULL,
    "credits_used" INTEGER NOT NULL DEFAULT 0,
    "bonus_credits" INTEGER NOT NULL DEFAULT 0,
    "top_up_balance_cents" INTEGER NOT NULL DEFAULT 0,
    "last_reset_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "next_reset_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credit_wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_transactions" (
    "id" TEXT NOT NULL,
    "wallet_id" TEXT NOT NULL,
    "transaction_type" "CreditTransactionType" NOT NULL,
    "feature" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "description" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cv_analysis_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_size" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "cv_analysis_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cv_analysis_data" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "analysis_data" JSONB NOT NULL,
    "overall_score" DOUBLE PRECISION,
    "progress_stage" TEXT,
    "progress_percent" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cv_analysis_data_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coaching_sessions" (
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
    "duration" INTEGER,
    "title" TEXT,
    "summary" TEXT,
    "audio_format" TEXT,
    "audio_size" INTEGER,
    "sample_rate" INTEGER,

    CONSTRAINT "coaching_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coaching_analysis_data" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "analysis_data" JSONB NOT NULL,
    "progress_stage" TEXT,
    "progress_percent" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coaching_analysis_data_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "cluster" TEXT,
    "role" TEXT,
    "name" TEXT,
    "description" TEXT,
    "goal" TEXT,
    "overall_score" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_tasks" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "name" TEXT,
    "description" TEXT,
    "goal" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_scenes" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "type" "SimulationSceneType" NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_scenes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_scene_choices" (
    "id" TEXT NOT NULL,
    "scene_id" TEXT NOT NULL,
    "help_tip" TEXT,
    "raw_content" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_scene_choices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_scene_classify" (
    "id" TEXT NOT NULL,
    "scene_id" TEXT NOT NULL,
    "help_tip" TEXT,
    "items_heading" TEXT,
    "submit_title" TEXT,
    "empty_state_message" TEXT,
    "raw_content" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_scene_classify_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_scene_description" (
    "id" TEXT NOT NULL,
    "scene_id" TEXT NOT NULL,
    "markdown" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_scene_description_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_scene_scores" (
    "id" TEXT NOT NULL,
    "scene_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "max_score" DOUBLE PRECISION NOT NULL,
    "status" "SimulationSceneScoreStatus" NOT NULL DEFAULT 'pending',
    "breakdown" JSONB,
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_scene_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_scene_progress" (
    "id" TEXT NOT NULL,
    "scene_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_scene_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_choice_stages" (
    "id" TEXT NOT NULL,
    "choice_id" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "question" TEXT NOT NULL,
    "allow_unsure" BOOLEAN NOT NULL DEFAULT false,
    "mode" "SimulationChoiceStageMode" NOT NULL DEFAULT 'single',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_choice_stages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_choice_options" (
    "id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "image_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_choice_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_choice_stage_correct_options" (
    "id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "option_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "simulation_choice_stage_correct_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_choice_stage_responses" (
    "id" TEXT NOT NULL,
    "scene_id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "choice_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_choice_stage_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_choice_stage_response_options" (
    "id" TEXT NOT NULL,
    "response_id" TEXT NOT NULL,
    "option_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "simulation_choice_stage_response_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_classify_bins" (
    "id" TEXT NOT NULL,
    "classify_id" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT,
    "bg_color" TEXT,
    "border_color" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_classify_bins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_classify_items" (
    "id" TEXT NOT NULL,
    "classify_id" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "image_url" TEXT,
    "image_query" TEXT,
    "correct_bin_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_classify_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_classify_placements" (
    "id" TEXT NOT NULL,
    "classify_id" TEXT NOT NULL,
    "scene_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "bin_id" TEXT,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_classify_placements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_scene_interactions" (
    "id" TEXT NOT NULL,
    "scene_id" TEXT NOT NULL,
    "persona_name" TEXT NOT NULL,
    "persona_role" TEXT,
    "persona_style" TEXT,
    "briefing_opening" TEXT NOT NULL,
    "briefing_summary" TEXT,
    "briefing_setting" TEXT,
    "difficulty" TEXT,
    "reading_level" TEXT,
    "voice_id" TEXT,
    "voice_model_id" TEXT,
    "max_turns" INTEGER NOT NULL DEFAULT 12,
    "max_duration_sec" INTEGER NOT NULL DEFAULT 480,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_scene_interactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interaction_objectives" (
    "id" TEXT NOT NULL,
    "interaction_id" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "completion_signal" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interaction_objectives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interaction_rubric_items" (
    "id" TEXT NOT NULL,
    "interaction_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "weight" INTEGER NOT NULL DEFAULT 1,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interaction_rubric_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interaction_agent_profiles" (
    "id" TEXT NOT NULL,
    "interaction_id" TEXT NOT NULL,
    "agent_key" TEXT NOT NULL,
    "cluster" TEXT,
    "role" TEXT,
    "speech_style" TEXT,
    "fallback_hints" TEXT,
    "voice_id" TEXT,
    "voice_model_id" TEXT,
    "similarity_hash" TEXT,
    "pinecone_vector_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interaction_agent_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interaction_conversation_sessions" (
    "id" TEXT NOT NULL,
    "interaction_id" TEXT NOT NULL,
    "agent_profile_id" TEXT,
    "user_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "max_turns" INTEGER NOT NULL,
    "max_duration_sec" INTEGER NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),
    "completion_reason" TEXT,
    "summary" TEXT,
    "score" INTEGER,
    "token_count" INTEGER,
    "objective_state" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interaction_conversation_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interaction_conversation_turns" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "objective_id" TEXT,
    "speaker" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "transcript" TEXT,
    "transcript_confidence" DOUBLE PRECISION,
    "audio_url" TEXT,
    "voice_id" TEXT,
    "latency_ms" INTEGER,
    "evaluation_status" TEXT,
    "hint_provided" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interaction_conversation_turns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interaction_conversation_turn_scores" (
    "id" TEXT NOT NULL,
    "turn_id" TEXT NOT NULL,
    "rubric_id" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "rationale" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interaction_conversation_turn_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interaction_score_progress" (
    "id" TEXT NOT NULL,
    "scene_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "conversation_id" TEXT,
    "total_turns" INTEGER NOT NULL DEFAULT 0,
    "processed_turns" INTEGER NOT NULL DEFAULT 0,
    "stage" "InteractionScoreStage" NOT NULL DEFAULT 'queued',
    "status" "InteractionScoreStatus" NOT NULL DEFAULT 'pending',
    "error" TEXT,
    "audio_started_at" TIMESTAMP(3),
    "audio_completed_at" TIMESTAMP(3),
    "transcript_started_at" TIMESTAMP(3),
    "transcript_completed_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interaction_score_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interaction_audio_scores" (
    "id" TEXT NOT NULL,
    "progress_id" TEXT NOT NULL,
    "conversation_id" TEXT,
    "turn_id" TEXT,
    "audio_key" TEXT NOT NULL,
    "audio_url" TEXT,
    "sequence" INTEGER,
    "transcript" TEXT,
    "duration_ms" INTEGER,
    "loudness" DOUBLE PRECISION,
    "overall_score" DOUBLE PRECISION,
    "summary" TEXT,
    "analysis" JSONB,
    "status" "InteractionAudioScoreStatus" NOT NULL DEFAULT 'pending',
    "error" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interaction_audio_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interaction_transcript_scores" (
    "id" TEXT NOT NULL,
    "progress_id" TEXT NOT NULL,
    "conversation_id" TEXT,
    "overall_score" DOUBLE PRECISION,
    "summary" TEXT,
    "details" JSONB,
    "status" "InteractionTranscriptScoreStatus" NOT NULL DEFAULT 'pending',
    "error" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interaction_transcript_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulation_generation_jobs" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "phase" "SimulationJobPhase" NOT NULL DEFAULT 'idle',
    "status" "SimulationJobStatus" NOT NULL DEFAULT 'idle',
    "message" TEXT,
    "error" TEXT,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "state" JSONB NOT NULL,
    "references" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "simulation_generation_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interview_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "organization_id" TEXT,
    "agent_id" TEXT,
    "conversation_id" TEXT,
    "status" "InterviewStatus" NOT NULL DEFAULT 'created',
    "metadata" JSONB,
    "started_at" TIMESTAMP(3),
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interview_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "self_advocacy_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "organization_id" TEXT,
    "title" TEXT NOT NULL,
    "status" "SelfAdvocacySessionStatus" NOT NULL DEFAULT 'created',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "last_activity_at" TIMESTAMP(3),
    "focus" TEXT,
    "notes" TEXT,
    "settings" JSONB NOT NULL,
    "module_progress" JSONB NOT NULL,
    "flows" JSONB NOT NULL,
    "exports" JSONB NOT NULL,

    CONSTRAINT "self_advocacy_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interview_transcripts" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "role" "InterviewRole" NOT NULL,
    "text" TEXT NOT NULL,
    "offset_ms" INTEGER,
    "turn" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "interview_transcripts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interview_webhook_events" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "interview_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interview_session_scores" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "conversation_id" TEXT,
    "agent_id" TEXT,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "content_score" DOUBLE PRECISION,
    "content_comments" TEXT,
    "technical_depth_score" DOUBLE PRECISION,
    "technical_depth_comments" TEXT,
    "behavioral_structure_score" DOUBLE PRECISION,
    "behavioral_structure_comments" TEXT,
    "seniority_signal_score" DOUBLE PRECISION,
    "seniority_signal_comments" TEXT,
    "conciseness_score" DOUBLE PRECISION,
    "conciseness_comments" TEXT,
    "relevance_score" DOUBLE PRECISION,
    "relevance_comments" TEXT,
    "communication_clarity_score" DOUBLE PRECISION,
    "communication_clarity_comments" TEXT,
    "confidence_tone_score" DOUBLE PRECISION,
    "confidence_tone_comments" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "interview_session_scores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "admins_email_key" ON "admins"("email");

-- CreateIndex
CREATE UNIQUE INDEX "user_invites_token_key" ON "user_invites"("token");

-- CreateIndex
CREATE UNIQUE INDEX "user_profiles_user_id_key" ON "user_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "organization_members_organization_id_user_id_key" ON "organization_members"("organization_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "organization_members_organization_id_invited_email_key" ON "organization_members"("organization_id", "invited_email");

-- CreateIndex
CREATE UNIQUE INDEX "credit_wallets_scope_id_key" ON "credit_wallets"("scope_id");

-- CreateIndex
CREATE INDEX "cv_analysis_sessions_organization_id_idx" ON "cv_analysis_sessions"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "cv_analysis_data_session_id_key" ON "cv_analysis_data"("session_id");

-- CreateIndex
CREATE INDEX "coaching_sessions_organization_id_idx" ON "coaching_sessions"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "coaching_analysis_data_session_id_key" ON "coaching_analysis_data"("session_id");

-- CreateIndex
CREATE INDEX "simulation_sessions_organization_id_idx" ON "simulation_sessions"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_scene_choices_scene_id_key" ON "simulation_scene_choices"("scene_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_scene_classify_scene_id_key" ON "simulation_scene_classify"("scene_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_scene_description_scene_id_key" ON "simulation_scene_description"("scene_id");

-- CreateIndex
CREATE INDEX "simulation_scene_scores_user_id_idx" ON "simulation_scene_scores"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_scene_scores_scene_id_user_id_key" ON "simulation_scene_scores"("scene_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_scene_progress_scene_id_user_id_key" ON "simulation_scene_progress"("scene_id", "user_id");

-- CreateIndex
CREATE INDEX "simulation_choice_stages_choice_id_order_idx" ON "simulation_choice_stages"("choice_id", "order");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_choice_stages_choice_id_external_id_key" ON "simulation_choice_stages"("choice_id", "external_id");

-- CreateIndex
CREATE INDEX "simulation_choice_options_stage_id_idx" ON "simulation_choice_options"("stage_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_choice_options_stage_id_external_id_key" ON "simulation_choice_options"("stage_id", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_choice_stage_correct_options_stage_id_option_id_key" ON "simulation_choice_stage_correct_options"("stage_id", "option_id");

-- CreateIndex
CREATE INDEX "simulation_choice_stage_responses_user_id_idx" ON "simulation_choice_stage_responses"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_choice_stage_responses_scene_id_stage_id_user_id_key" ON "simulation_choice_stage_responses"("scene_id", "stage_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_choice_stage_response_options_response_id_option_key" ON "simulation_choice_stage_response_options"("response_id", "option_id");

-- CreateIndex
CREATE INDEX "simulation_classify_bins_classify_id_order_idx" ON "simulation_classify_bins"("classify_id", "order");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_classify_bins_classify_id_external_id_key" ON "simulation_classify_bins"("classify_id", "external_id");

-- CreateIndex
CREATE INDEX "simulation_classify_items_correct_bin_id_idx" ON "simulation_classify_items"("correct_bin_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_classify_items_classify_id_external_id_key" ON "simulation_classify_items"("classify_id", "external_id");

-- CreateIndex
CREATE INDEX "simulation_classify_placements_user_id_idx" ON "simulation_classify_placements"("user_id");

-- CreateIndex
CREATE INDEX "simulation_classify_placements_scene_id_user_id_idx" ON "simulation_classify_placements"("scene_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_classify_placements_classify_id_item_id_user_id_key" ON "simulation_classify_placements"("classify_id", "item_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_scene_interactions_scene_id_key" ON "simulation_scene_interactions"("scene_id");

-- CreateIndex
CREATE INDEX "interaction_objectives_interaction_id_order_idx" ON "interaction_objectives"("interaction_id", "order");

-- CreateIndex
CREATE INDEX "interaction_rubric_items_interaction_id_key_idx" ON "interaction_rubric_items"("interaction_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "interaction_agent_profiles_interaction_id_agent_key_key" ON "interaction_agent_profiles"("interaction_id", "agent_key");

-- CreateIndex
CREATE INDEX "interaction_conversation_sessions_interaction_id_status_idx" ON "interaction_conversation_sessions"("interaction_id", "status");

-- CreateIndex
CREATE INDEX "interaction_conversation_turns_session_id_sequence_idx" ON "interaction_conversation_turns"("session_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "interaction_conversation_turn_scores_turn_id_rubric_id_key" ON "interaction_conversation_turn_scores"("turn_id", "rubric_id");

-- CreateIndex
CREATE INDEX "interaction_score_progress_conversation_id_idx" ON "interaction_score_progress"("conversation_id");

-- CreateIndex
CREATE INDEX "interaction_score_progress_user_id_idx" ON "interaction_score_progress"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "interaction_score_progress_scene_id_user_id_key" ON "interaction_score_progress"("scene_id", "user_id");

-- CreateIndex
CREATE INDEX "interaction_audio_scores_progress_id_idx" ON "interaction_audio_scores"("progress_id");

-- CreateIndex
CREATE INDEX "interaction_audio_scores_conversation_id_idx" ON "interaction_audio_scores"("conversation_id");

-- CreateIndex
CREATE INDEX "interaction_audio_scores_turn_id_idx" ON "interaction_audio_scores"("turn_id");

-- CreateIndex
CREATE UNIQUE INDEX "interaction_audio_scores_progress_id_audio_key_key" ON "interaction_audio_scores"("progress_id", "audio_key");

-- CreateIndex
CREATE UNIQUE INDEX "interaction_transcript_scores_progress_id_key" ON "interaction_transcript_scores"("progress_id");

-- CreateIndex
CREATE INDEX "interaction_transcript_scores_conversation_id_idx" ON "interaction_transcript_scores"("conversation_id");

-- CreateIndex
CREATE UNIQUE INDEX "simulation_generation_jobs_session_id_key" ON "simulation_generation_jobs"("session_id");

-- CreateIndex
CREATE INDEX "interview_sessions_user_id_idx" ON "interview_sessions"("user_id");

-- CreateIndex
CREATE INDEX "interview_sessions_organization_id_idx" ON "interview_sessions"("organization_id");

-- CreateIndex
CREATE INDEX "interview_sessions_conversation_id_idx" ON "interview_sessions"("conversation_id");

-- CreateIndex
CREATE INDEX "self_advocacy_sessions_user_id_idx" ON "self_advocacy_sessions"("user_id");

-- CreateIndex
CREATE INDEX "self_advocacy_sessions_organization_id_idx" ON "self_advocacy_sessions"("organization_id");

-- CreateIndex
CREATE INDEX "interview_transcripts_session_id_created_at_idx" ON "interview_transcripts"("session_id", "created_at");

-- CreateIndex
CREATE INDEX "interview_webhook_events_session_id_created_at_idx" ON "interview_webhook_events"("session_id", "created_at");

-- CreateIndex
CREATE INDEX "interview_session_scores_session_id_created_at_idx" ON "interview_session_scores"("session_id", "created_at");

-- CreateIndex
CREATE INDEX "interview_session_scores_conversation_id_idx" ON "interview_session_scores"("conversation_id");

-- AddForeignKey
ALTER TABLE "user_invites" ADD CONSTRAINT "user_invites_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_invites" ADD CONSTRAINT "user_invites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_invites" ADD CONSTRAINT "user_invites_created_by_admin_id_fkey" FOREIGN KEY ("created_by_admin_id") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_created_by_admin_id_fkey" FOREIGN KEY ("created_by_admin_id") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_invited_by_admin_id_fkey" FOREIGN KEY ("invited_by_admin_id") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_transactions" ADD CONSTRAINT "credit_transactions_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "credit_wallets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cv_analysis_sessions" ADD CONSTRAINT "cv_analysis_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cv_analysis_sessions" ADD CONSTRAINT "cv_analysis_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cv_analysis_data" ADD CONSTRAINT "cv_analysis_data_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "cv_analysis_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coaching_sessions" ADD CONSTRAINT "coaching_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coaching_sessions" ADD CONSTRAINT "coaching_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coaching_analysis_data" ADD CONSTRAINT "coaching_analysis_data_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "coaching_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_sessions" ADD CONSTRAINT "simulation_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_sessions" ADD CONSTRAINT "simulation_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_tasks" ADD CONSTRAINT "simulation_tasks_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "simulation_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_scenes" ADD CONSTRAINT "simulation_scenes_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "simulation_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_scene_choices" ADD CONSTRAINT "simulation_scene_choices_scene_id_fkey" FOREIGN KEY ("scene_id") REFERENCES "simulation_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_scene_classify" ADD CONSTRAINT "simulation_scene_classify_scene_id_fkey" FOREIGN KEY ("scene_id") REFERENCES "simulation_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_scene_description" ADD CONSTRAINT "simulation_scene_description_scene_id_fkey" FOREIGN KEY ("scene_id") REFERENCES "simulation_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_scene_scores" ADD CONSTRAINT "simulation_scene_scores_scene_id_fkey" FOREIGN KEY ("scene_id") REFERENCES "simulation_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_scene_scores" ADD CONSTRAINT "simulation_scene_scores_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_scene_progress" ADD CONSTRAINT "simulation_scene_progress_scene_id_fkey" FOREIGN KEY ("scene_id") REFERENCES "simulation_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_scene_progress" ADD CONSTRAINT "simulation_scene_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_choice_stages" ADD CONSTRAINT "simulation_choice_stages_choice_id_fkey" FOREIGN KEY ("choice_id") REFERENCES "simulation_scene_choices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_choice_options" ADD CONSTRAINT "simulation_choice_options_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "simulation_choice_stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_choice_stage_correct_options" ADD CONSTRAINT "simulation_choice_stage_correct_options_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "simulation_choice_stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_choice_stage_correct_options" ADD CONSTRAINT "simulation_choice_stage_correct_options_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "simulation_choice_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_choice_stage_responses" ADD CONSTRAINT "simulation_choice_stage_responses_scene_id_fkey" FOREIGN KEY ("scene_id") REFERENCES "simulation_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_choice_stage_responses" ADD CONSTRAINT "simulation_choice_stage_responses_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "simulation_choice_stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_choice_stage_responses" ADD CONSTRAINT "simulation_choice_stage_responses_choice_id_fkey" FOREIGN KEY ("choice_id") REFERENCES "simulation_scene_choices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_choice_stage_responses" ADD CONSTRAINT "simulation_choice_stage_responses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_choice_stage_response_options" ADD CONSTRAINT "simulation_choice_stage_response_options_response_id_fkey" FOREIGN KEY ("response_id") REFERENCES "simulation_choice_stage_responses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_choice_stage_response_options" ADD CONSTRAINT "simulation_choice_stage_response_options_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "simulation_choice_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_classify_bins" ADD CONSTRAINT "simulation_classify_bins_classify_id_fkey" FOREIGN KEY ("classify_id") REFERENCES "simulation_scene_classify"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_classify_items" ADD CONSTRAINT "simulation_classify_items_classify_id_fkey" FOREIGN KEY ("classify_id") REFERENCES "simulation_scene_classify"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_classify_items" ADD CONSTRAINT "simulation_classify_items_correct_bin_id_fkey" FOREIGN KEY ("correct_bin_id") REFERENCES "simulation_classify_bins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_classify_placements" ADD CONSTRAINT "simulation_classify_placements_classify_id_fkey" FOREIGN KEY ("classify_id") REFERENCES "simulation_scene_classify"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_classify_placements" ADD CONSTRAINT "simulation_classify_placements_scene_id_fkey" FOREIGN KEY ("scene_id") REFERENCES "simulation_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_classify_placements" ADD CONSTRAINT "simulation_classify_placements_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "simulation_classify_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_classify_placements" ADD CONSTRAINT "simulation_classify_placements_bin_id_fkey" FOREIGN KEY ("bin_id") REFERENCES "simulation_classify_bins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_classify_placements" ADD CONSTRAINT "simulation_classify_placements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_scene_interactions" ADD CONSTRAINT "simulation_scene_interactions_scene_id_fkey" FOREIGN KEY ("scene_id") REFERENCES "simulation_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_objectives" ADD CONSTRAINT "interaction_objectives_interaction_id_fkey" FOREIGN KEY ("interaction_id") REFERENCES "simulation_scene_interactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_rubric_items" ADD CONSTRAINT "interaction_rubric_items_interaction_id_fkey" FOREIGN KEY ("interaction_id") REFERENCES "simulation_scene_interactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_agent_profiles" ADD CONSTRAINT "interaction_agent_profiles_interaction_id_fkey" FOREIGN KEY ("interaction_id") REFERENCES "simulation_scene_interactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_conversation_sessions" ADD CONSTRAINT "interaction_conversation_sessions_interaction_id_fkey" FOREIGN KEY ("interaction_id") REFERENCES "simulation_scene_interactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_conversation_sessions" ADD CONSTRAINT "interaction_conversation_sessions_agent_profile_id_fkey" FOREIGN KEY ("agent_profile_id") REFERENCES "interaction_agent_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_conversation_turns" ADD CONSTRAINT "interaction_conversation_turns_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "interaction_conversation_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_conversation_turns" ADD CONSTRAINT "interaction_conversation_turns_objective_id_fkey" FOREIGN KEY ("objective_id") REFERENCES "interaction_objectives"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_conversation_turn_scores" ADD CONSTRAINT "interaction_conversation_turn_scores_turn_id_fkey" FOREIGN KEY ("turn_id") REFERENCES "interaction_conversation_turns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_conversation_turn_scores" ADD CONSTRAINT "interaction_conversation_turn_scores_rubric_id_fkey" FOREIGN KEY ("rubric_id") REFERENCES "interaction_rubric_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_score_progress" ADD CONSTRAINT "interaction_score_progress_scene_id_fkey" FOREIGN KEY ("scene_id") REFERENCES "simulation_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_score_progress" ADD CONSTRAINT "interaction_score_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_score_progress" ADD CONSTRAINT "interaction_score_progress_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "interaction_conversation_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_audio_scores" ADD CONSTRAINT "interaction_audio_scores_progress_id_fkey" FOREIGN KEY ("progress_id") REFERENCES "interaction_score_progress"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_audio_scores" ADD CONSTRAINT "interaction_audio_scores_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "interaction_conversation_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_audio_scores" ADD CONSTRAINT "interaction_audio_scores_turn_id_fkey" FOREIGN KEY ("turn_id") REFERENCES "interaction_conversation_turns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_transcript_scores" ADD CONSTRAINT "interaction_transcript_scores_progress_id_fkey" FOREIGN KEY ("progress_id") REFERENCES "interaction_score_progress"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interaction_transcript_scores" ADD CONSTRAINT "interaction_transcript_scores_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "interaction_conversation_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_generation_jobs" ADD CONSTRAINT "simulation_generation_jobs_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "simulation_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_generation_jobs" ADD CONSTRAINT "simulation_generation_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_sessions" ADD CONSTRAINT "interview_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_sessions" ADD CONSTRAINT "interview_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "self_advocacy_sessions" ADD CONSTRAINT "self_advocacy_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "self_advocacy_sessions" ADD CONSTRAINT "self_advocacy_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_transcripts" ADD CONSTRAINT "interview_transcripts_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "interview_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_webhook_events" ADD CONSTRAINT "interview_webhook_events_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "interview_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interview_session_scores" ADD CONSTRAINT "interview_session_scores_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "interview_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
