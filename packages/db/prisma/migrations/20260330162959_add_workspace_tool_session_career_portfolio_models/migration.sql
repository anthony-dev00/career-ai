-- CreateEnum
CREATE TYPE "ToolSessionStatus" AS ENUM ('LAUNCHED', 'IN_PROGRESS', 'COMPLETED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "PortfolioItemType" AS ENUM ('JOURNAL_ENTRY', 'CAREER_PLAN', 'CV_DRAFT', 'SPEECH_RECORDING', 'INTERVIEW_TRANSCRIPT', 'SIMULATION_DEBRIEF', 'SELF_ASSESSMENT', 'CUSTOM');

-- CreateTable
CREATE TABLE "student_lesson_workspaces" (
    "id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "lesson_progress_id" TEXT NOT NULL,
    "journal_content" JSONB,
    "assessment_responses" JSONB,
    "goal_plan_data" JSONB,
    "activity_steps" JSONB,
    "career_search_history" JSONB,
    "financial_plan_data" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_lesson_workspaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_tool_sessions" (
    "id" TEXT NOT NULL,
    "lesson_progress_id" TEXT NOT NULL,
    "tool_type" "CurriculumToolType" NOT NULL,
    "cv_session_id" TEXT,
    "speech_session_id" TEXT,
    "interview_session_id" TEXT,
    "simulation_run_id" TEXT,
    "status" "ToolSessionStatus" NOT NULL DEFAULT 'LAUNCHED',
    "score" DOUBLE PRECISION,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lesson_tool_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "career_data" (
    "id" TEXT NOT NULL,
    "onet_code" TEXT,
    "bls_code" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "cluster" TEXT NOT NULL,
    "median_salary" INTEGER,
    "salary_range" JSONB,
    "growth_outlook" TEXT,
    "growth_percent" DOUBLE PRECISION,
    "education_typical" TEXT,
    "education_requirements" JSONB,
    "key_skills" TEXT[],
    "day_in_the_life" TEXT,
    "texas_specific" JSONB,
    "last_synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "career_data_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "peer_review_assignments" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "reviewer_id" TEXT NOT NULL,
    "reviewee_id" TEXT NOT NULL,
    "shared_item_type" TEXT NOT NULL,
    "feedback" JSONB,
    "submitted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "peer_review_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_portfolio_items" (
    "id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "item_type" "PortfolioItemType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "lesson_id" TEXT,
    "cv_session_id" TEXT,
    "speech_session_id" TEXT,
    "content" JSONB,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_portfolio_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "student_lesson_workspaces_lesson_progress_id_key" ON "student_lesson_workspaces"("lesson_progress_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_lesson_workspaces_student_id_lesson_progress_id_key" ON "student_lesson_workspaces"("student_id", "lesson_progress_id");

-- CreateIndex
CREATE UNIQUE INDEX "career_data_onet_code_key" ON "career_data"("onet_code");

-- CreateIndex
CREATE INDEX "career_data_cluster_idx" ON "career_data"("cluster");

-- CreateIndex
CREATE INDEX "career_data_title_idx" ON "career_data"("title");

-- CreateIndex
CREATE UNIQUE INDEX "peer_review_assignments_class_id_lesson_id_reviewer_id_revi_key" ON "peer_review_assignments"("class_id", "lesson_id", "reviewer_id", "reviewee_id");

-- AddForeignKey
ALTER TABLE "student_lesson_workspaces" ADD CONSTRAINT "student_lesson_workspaces_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_lesson_workspaces" ADD CONSTRAINT "student_lesson_workspaces_lesson_progress_id_fkey" FOREIGN KEY ("lesson_progress_id") REFERENCES "student_lesson_progress"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_tool_sessions" ADD CONSTRAINT "lesson_tool_sessions_lesson_progress_id_fkey" FOREIGN KEY ("lesson_progress_id") REFERENCES "student_lesson_progress"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_portfolio_items" ADD CONSTRAINT "student_portfolio_items_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
