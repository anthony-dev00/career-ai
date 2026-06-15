-- CreateEnum
CREATE TYPE "SelfAdvocacyFlowOutputStatus" AS ENUM ('pending', 'generated', 'failed');

-- CreateTable
CREATE TABLE "self_advocacy_module_billings" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "module_id" TEXT NOT NULL,
    "billed" BOOLEAN NOT NULL DEFAULT false,
    "billed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "self_advocacy_module_billings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "self_advocacy_flow_outputs" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "module_id" TEXT NOT NULL,
    "flow_id" TEXT NOT NULL,
    "status" "SelfAdvocacyFlowOutputStatus" NOT NULL DEFAULT 'pending',
    "output" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "self_advocacy_flow_outputs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "self_advocacy_step_responses" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "module_id" TEXT NOT NULL,
    "flow_id" TEXT NOT NULL,
    "step_id" TEXT NOT NULL,
    "response" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "self_advocacy_step_responses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "self_advocacy_module_billings_user_id_idx" ON "self_advocacy_module_billings"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "self_advocacy_module_billings_session_id_module_id_key" ON "self_advocacy_module_billings"("session_id", "module_id");

-- CreateIndex
CREATE INDEX "self_advocacy_flow_outputs_session_id_idx" ON "self_advocacy_flow_outputs"("session_id");

-- CreateIndex
CREATE INDEX "self_advocacy_flow_outputs_user_id_idx" ON "self_advocacy_flow_outputs"("user_id");

-- CreateIndex
CREATE INDEX "self_advocacy_flow_outputs_flow_id_idx" ON "self_advocacy_flow_outputs"("flow_id");

-- CreateIndex
CREATE UNIQUE INDEX "self_advocacy_flow_outputs_session_id_flow_id_key" ON "self_advocacy_flow_outputs"("session_id", "flow_id");

-- CreateIndex
CREATE INDEX "self_advocacy_step_responses_session_id_idx" ON "self_advocacy_step_responses"("session_id");

-- CreateIndex
CREATE INDEX "self_advocacy_step_responses_user_id_idx" ON "self_advocacy_step_responses"("user_id");

-- CreateIndex
CREATE INDEX "self_advocacy_step_responses_flow_id_idx" ON "self_advocacy_step_responses"("flow_id");

-- CreateIndex
CREATE UNIQUE INDEX "self_advocacy_step_responses_session_id_step_id_key" ON "self_advocacy_step_responses"("session_id", "step_id");

-- AddForeignKey
ALTER TABLE "self_advocacy_module_billings" ADD CONSTRAINT "self_advocacy_module_billings_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "self_advocacy_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "self_advocacy_module_billings" ADD CONSTRAINT "self_advocacy_module_billings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "self_advocacy_flow_outputs" ADD CONSTRAINT "self_advocacy_flow_outputs_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "self_advocacy_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "self_advocacy_flow_outputs" ADD CONSTRAINT "self_advocacy_flow_outputs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "self_advocacy_step_responses" ADD CONSTRAINT "self_advocacy_step_responses_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "self_advocacy_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "self_advocacy_step_responses" ADD CONSTRAINT "self_advocacy_step_responses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
