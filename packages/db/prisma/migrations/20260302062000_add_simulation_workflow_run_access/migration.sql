-- CreateEnum
CREATE TYPE "SimulationOwnershipScope" AS ENUM ('global', 'tenant');

-- CreateEnum
CREATE TYPE "SimulationVisibilityScope" AS ENUM ('global', 'tenant', 'individual');

-- CreateEnum
CREATE TYPE "SimulationWorkflowResourceType" AS ENUM ('session', 'ready_made_template', 'generation_job');

-- CreateTable
CREATE TABLE "simulation_workflow_run_access" (
    "id" TEXT NOT NULL,
    "workflow_id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "workflow_name" TEXT NOT NULL,
    "resource_type" "SimulationWorkflowResourceType" NOT NULL,
    "resource_id" TEXT NOT NULL,
    "user_id" TEXT,
    "organization_id" TEXT,
    "ownership_scope" "SimulationOwnershipScope" NOT NULL DEFAULT 'tenant',
    "visibility_scope" "SimulationVisibilityScope" NOT NULL DEFAULT 'individual',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulation_workflow_run_access_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "simulation_workflow_run_access_workflow_id_run_id_key" ON "simulation_workflow_run_access"("workflow_id", "run_id");

-- CreateIndex
CREATE INDEX "simulation_workflow_run_access_resource_type_resource_id_idx" ON "simulation_workflow_run_access"("resource_type", "resource_id");

-- CreateIndex
CREATE INDEX "simulation_workflow_run_access_user_id_idx" ON "simulation_workflow_run_access"("user_id");

-- CreateIndex
CREATE INDEX "simulation_workflow_run_access_organization_id_idx" ON "simulation_workflow_run_access"("organization_id");

-- AddForeignKey
ALTER TABLE "simulation_workflow_run_access" ADD CONSTRAINT "simulation_workflow_run_access_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulation_workflow_run_access" ADD CONSTRAINT "simulation_workflow_run_access_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
