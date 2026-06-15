-- CreateEnum
CREATE TYPE "ReadyMadeWorkSimulationStatus" AS ENUM ('active', 'archived');

-- AlterTable
ALTER TABLE "simulation_generation_jobs"
ADD COLUMN "completion_email_sent_at" TIMESTAMP(3),
ADD COLUMN "completion_email_error" TEXT;

-- CreateTable
CREATE TABLE "ready_made_work_simulations" (
    "id" TEXT NOT NULL,
    "cluster" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "name" TEXT,
    "description" TEXT,
    "goal" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "ReadyMadeWorkSimulationStatus" NOT NULL DEFAULT 'active',
    "source_model" TEXT,
    "blueprint" JSONB NOT NULL,
    "generated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ready_made_work_simulations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ready_made_work_simulations_cluster_role_key" ON "ready_made_work_simulations"("cluster", "role");

-- CreateIndex
CREATE INDEX "ready_made_work_simulations_status_cluster_idx" ON "ready_made_work_simulations"("status", "cluster");

-- CreateIndex
CREATE INDEX "ready_made_work_simulations_cluster_role_status_idx" ON "ready_made_work_simulations"("cluster", "role", "status");
