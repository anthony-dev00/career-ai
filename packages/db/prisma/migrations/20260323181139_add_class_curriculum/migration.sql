-- CreateEnum
CREATE TYPE "OrganizationMemberRole" AS ENUM ('STUDENT', 'TEACHER', 'ORG_ADMIN');

-- CreateEnum
CREATE TYPE "CurriculumModelType" AS ENUM ('SIX_WEEK', 'NINE_WEEK', 'FIFTY_TWO_WEEK', 'ONE_SEMESTER', 'TWO_SEMESTER');

-- CreateEnum
CREATE TYPE "CurriculumToolType" AS ENUM ('NONE', 'CV_ANALYSIS', 'AI_INTERVIEW', 'SPEECH_COACH', 'WORK_SIMULATION', 'ALL');

-- CreateEnum
CREATE TYPE "CurriculumProgressStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED');

-- AlterTable
ALTER TABLE "organization_members" ADD COLUMN     "role" "OrganizationMemberRole" NOT NULL DEFAULT 'STUDENT';

-- CreateTable
CREATE TABLE "classes" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "organization_id" TEXT NOT NULL,
    "teacher_id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_enrollments" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "enrolled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "class_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teks_standards" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "chapter" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "grade_level" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teks_standards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_templates" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "model_type" "CurriculumModelType" NOT NULL,
    "total_weeks" INTEGER NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculum_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_units" (
    "id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "order" INTEGER NOT NULL,
    "tool_type" "CurriculumToolType",
    "teks_code" TEXT,
    "teks_description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculum_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_weeks" (
    "id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,
    "week_number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "order" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculum_weeks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_lessons" (
    "id" TEXT NOT NULL,
    "week_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "objective" TEXT,
    "order" INTEGER NOT NULL,
    "instruction_content" JSONB,
    "tool_activity_config" JSONB,
    "reflection_prompt" TEXT,
    "duration_minutes" INTEGER NOT NULL DEFAULT 60,
    "vocabulary" TEXT[],
    "teks_code" TEXT,
    "teks_objective" TEXT,
    "teks_standard_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculum_lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_quizzes" (
    "id" TEXT NOT NULL,
    "week_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculum_quizzes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_tests" (
    "id" TEXT NOT NULL,
    "week_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "question_count" INTEGER NOT NULL DEFAULT 20,
    "passing_score" INTEGER NOT NULL DEFAULT 70,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculum_tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_questions" (
    "id" TEXT NOT NULL,
    "quiz_id" TEXT,
    "test_id" TEXT,
    "question_text" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "explanation" TEXT,
    "order" INTEGER NOT NULL,
    "teks_code" TEXT,
    "teks_standard_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculum_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_curricula" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_curricula_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_curriculum_units" (
    "id" TEXT NOT NULL,
    "class_curriculum_id" TEXT NOT NULL,
    "source_unit_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "order" INTEGER NOT NULL,
    "tool_type" "CurriculumToolType",
    "teks_code" TEXT,
    "teks_description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_curriculum_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_curriculum_weeks" (
    "id" TEXT NOT NULL,
    "class_unit_id" TEXT NOT NULL,
    "source_week_id" TEXT NOT NULL,
    "week_number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "order" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_curriculum_weeks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_curriculum_lessons" (
    "id" TEXT NOT NULL,
    "class_week_id" TEXT NOT NULL,
    "source_lesson_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "objective" TEXT,
    "order" INTEGER NOT NULL,
    "instruction_content" JSONB,
    "tool_activity_config" JSONB,
    "reflection_prompt" TEXT,
    "duration_minutes" INTEGER NOT NULL DEFAULT 60,
    "vocabulary" TEXT[],
    "teks_code" TEXT,
    "teks_objective" TEXT,
    "teks_standard_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_curriculum_lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_curriculum_quizzes" (
    "id" TEXT NOT NULL,
    "class_week_id" TEXT NOT NULL,
    "source_quiz_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_curriculum_quizzes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_curriculum_tests" (
    "id" TEXT NOT NULL,
    "class_week_id" TEXT NOT NULL,
    "source_test_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "question_count" INTEGER NOT NULL DEFAULT 20,
    "passing_score" INTEGER NOT NULL DEFAULT 70,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_curriculum_tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_curriculum_questions" (
    "id" TEXT NOT NULL,
    "class_quiz_id" TEXT,
    "class_test_id" TEXT,
    "source_question_id" TEXT NOT NULL,
    "question_text" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "explanation" TEXT,
    "order" INTEGER NOT NULL,
    "teks_code" TEXT,
    "teks_standard_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_curriculum_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_lesson_progress" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "class_lesson_id" TEXT NOT NULL,
    "status" "CurriculumProgressStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "reflection" TEXT,
    "tool_session_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_lesson_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_quiz_submissions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "class_quiz_id" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_quiz_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_test_submissions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "class_test_id" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_test_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "class_enrollments_class_id_student_id_key" ON "class_enrollments"("class_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "teks_standards_code_key" ON "teks_standards"("code");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_templates_slug_key" ON "curriculum_templates"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_quizzes_week_id_key" ON "curriculum_quizzes"("week_id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_tests_week_id_key" ON "curriculum_tests"("week_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_curricula_class_id_key" ON "class_curricula"("class_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_curriculum_quizzes_class_week_id_key" ON "class_curriculum_quizzes"("class_week_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_curriculum_tests_class_week_id_key" ON "class_curriculum_tests"("class_week_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_lesson_progress_user_id_class_lesson_id_key" ON "student_lesson_progress"("user_id", "class_lesson_id");

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_enrollments" ADD CONSTRAINT "class_enrollments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_enrollments" ADD CONSTRAINT "class_enrollments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_units" ADD CONSTRAINT "curriculum_units_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "curriculum_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_weeks" ADD CONSTRAINT "curriculum_weeks_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "curriculum_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_lessons" ADD CONSTRAINT "curriculum_lessons_week_id_fkey" FOREIGN KEY ("week_id") REFERENCES "curriculum_weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_lessons" ADD CONSTRAINT "curriculum_lessons_teks_standard_id_fkey" FOREIGN KEY ("teks_standard_id") REFERENCES "teks_standards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_quizzes" ADD CONSTRAINT "curriculum_quizzes_week_id_fkey" FOREIGN KEY ("week_id") REFERENCES "curriculum_weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_tests" ADD CONSTRAINT "curriculum_tests_week_id_fkey" FOREIGN KEY ("week_id") REFERENCES "curriculum_weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_questions" ADD CONSTRAINT "curriculum_questions_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "curriculum_quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_questions" ADD CONSTRAINT "curriculum_questions_test_id_fkey" FOREIGN KEY ("test_id") REFERENCES "curriculum_tests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_questions" ADD CONSTRAINT "curriculum_questions_teks_standard_id_fkey" FOREIGN KEY ("teks_standard_id") REFERENCES "teks_standards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curricula" ADD CONSTRAINT "class_curricula_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curricula" ADD CONSTRAINT "class_curricula_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "curriculum_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_units" ADD CONSTRAINT "class_curriculum_units_class_curriculum_id_fkey" FOREIGN KEY ("class_curriculum_id") REFERENCES "class_curricula"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_weeks" ADD CONSTRAINT "class_curriculum_weeks_class_unit_id_fkey" FOREIGN KEY ("class_unit_id") REFERENCES "class_curriculum_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_lessons" ADD CONSTRAINT "class_curriculum_lessons_class_week_id_fkey" FOREIGN KEY ("class_week_id") REFERENCES "class_curriculum_weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_lessons" ADD CONSTRAINT "class_curriculum_lessons_source_lesson_id_fkey" FOREIGN KEY ("source_lesson_id") REFERENCES "curriculum_lessons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_lessons" ADD CONSTRAINT "class_curriculum_lessons_teks_standard_id_fkey" FOREIGN KEY ("teks_standard_id") REFERENCES "teks_standards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_quizzes" ADD CONSTRAINT "class_curriculum_quizzes_class_week_id_fkey" FOREIGN KEY ("class_week_id") REFERENCES "class_curriculum_weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_quizzes" ADD CONSTRAINT "class_curriculum_quizzes_source_quiz_id_fkey" FOREIGN KEY ("source_quiz_id") REFERENCES "curriculum_quizzes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_tests" ADD CONSTRAINT "class_curriculum_tests_class_week_id_fkey" FOREIGN KEY ("class_week_id") REFERENCES "class_curriculum_weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_tests" ADD CONSTRAINT "class_curriculum_tests_source_test_id_fkey" FOREIGN KEY ("source_test_id") REFERENCES "curriculum_tests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_questions" ADD CONSTRAINT "class_curriculum_questions_class_quiz_id_fkey" FOREIGN KEY ("class_quiz_id") REFERENCES "class_curriculum_quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_questions" ADD CONSTRAINT "class_curriculum_questions_class_test_id_fkey" FOREIGN KEY ("class_test_id") REFERENCES "class_curriculum_tests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_questions" ADD CONSTRAINT "class_curriculum_questions_source_question_id_fkey" FOREIGN KEY ("source_question_id") REFERENCES "curriculum_questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_curriculum_questions" ADD CONSTRAINT "class_curriculum_questions_teks_standard_id_fkey" FOREIGN KEY ("teks_standard_id") REFERENCES "teks_standards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_lesson_progress" ADD CONSTRAINT "student_lesson_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_lesson_progress" ADD CONSTRAINT "student_lesson_progress_class_lesson_id_fkey" FOREIGN KEY ("class_lesson_id") REFERENCES "class_curriculum_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_quiz_submissions" ADD CONSTRAINT "student_quiz_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_quiz_submissions" ADD CONSTRAINT "student_quiz_submissions_class_quiz_id_fkey" FOREIGN KEY ("class_quiz_id") REFERENCES "class_curriculum_quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_test_submissions" ADD CONSTRAINT "student_test_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_test_submissions" ADD CONSTRAINT "student_test_submissions_class_test_id_fkey" FOREIGN KEY ("class_test_id") REFERENCES "class_curriculum_tests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
