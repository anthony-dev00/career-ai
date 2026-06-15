-- CreateEnum
CREATE TYPE "AdminWorkSimulationVisibilityMode" AS ENUM ('all_orgs', 'selected_orgs');

-- CreateEnum
CREATE TYPE "AdminSimulationGenerationBatchStatus" AS ENUM ('queued', 'running', 'completed', 'failed', 'partial');

-- CreateEnum
CREATE TYPE "AdminSimulationGenerationItemStatus" AS ENUM ('queued', 'running', 'completed', 'failed', 'degraded');

-- AlterTable
ALTER TABLE "ready_made_work_simulations"
ADD COLUMN "visibility_mode" "AdminWorkSimulationVisibilityMode" NOT NULL DEFAULT 'all_orgs';

-- CreateTable
CREATE TABLE "ready_made_work_simulation_org_access" (
    "id" TEXT NOT NULL,
    "ready_made_id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ready_made_work_simulation_org_access_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_simulation_generation_batches" (
    "id" TEXT NOT NULL,
    "admin_id" TEXT NOT NULL,
    "status" "AdminSimulationGenerationBatchStatus" NOT NULL DEFAULT 'queued',
    "visibility_mode" "AdminWorkSimulationVisibilityMode" NOT NULL DEFAULT 'all_orgs',
    "organization_ids" JSONB NOT NULL,
    "rows" JSONB NOT NULL,
    "total_items" INTEGER NOT NULL DEFAULT 0,
    "completed_items" INTEGER NOT NULL DEFAULT 0,
    "failed_items" INTEGER NOT NULL DEFAULT 0,
    "progress_percent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_simulation_generation_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_simulation_generation_items" (
    "id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "cluster" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "task_count" INTEGER NOT NULL DEFAULT 3,
    "status" "AdminSimulationGenerationItemStatus" NOT NULL DEFAULT 'queued',
    "progress_percent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "template_id" TEXT,
    "workflow_id" TEXT,
    "run_id" TEXT,
    "message" TEXT,
    "error" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_simulation_generation_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ready_made_work_simulation_org_access_ready_made_id_organization_id_key" ON "ready_made_work_simulation_org_access"("ready_made_id", "organization_id");

-- CreateIndex
CREATE INDEX "ready_made_work_simulation_org_access_organization_id_idx" ON "ready_made_work_simulation_org_access"("organization_id");

-- CreateIndex
CREATE INDEX "admin_simulation_generation_batches_admin_id_created_at_idx" ON "admin_simulation_generation_batches"("admin_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "admin_simulation_generation_items_workflow_id_run_id_key" ON "admin_simulation_generation_items"("workflow_id", "run_id");

-- CreateIndex
CREATE INDEX "admin_simulation_generation_items_batch_id_status_idx" ON "admin_simulation_generation_items"("batch_id", "status");

-- CreateIndex
CREATE INDEX "admin_simulation_generation_items_cluster_role_idx" ON "admin_simulation_generation_items"("cluster", "role");

-- AddForeignKey
ALTER TABLE "ready_made_work_simulation_org_access" ADD CONSTRAINT "ready_made_work_simulation_org_access_ready_made_id_fkey" FOREIGN KEY ("ready_made_id") REFERENCES "ready_made_work_simulations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ready_made_work_simulation_org_access" ADD CONSTRAINT "ready_made_work_simulation_org_access_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_simulation_generation_batches" ADD CONSTRAINT "admin_simulation_generation_batches_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_simulation_generation_items" ADD CONSTRAINT "admin_simulation_generation_items_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "admin_simulation_generation_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_simulation_generation_items" ADD CONSTRAINT "admin_simulation_generation_items_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "ready_made_work_simulations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
