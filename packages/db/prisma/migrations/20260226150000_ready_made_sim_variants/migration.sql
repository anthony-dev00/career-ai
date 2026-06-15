-- AlterTable
ALTER TABLE "ready_made_work_simulations"
ADD COLUMN "variant_index" INTEGER NOT NULL DEFAULT 1;

-- DropIndex
DROP INDEX IF EXISTS "ready_made_work_simulations_cluster_role_key";

-- DropIndex
DROP INDEX IF EXISTS "ready_made_work_simulations_cluster_role_status_idx";

-- CreateIndex
CREATE UNIQUE INDEX "ready_made_work_simulations_cluster_role_variant_index_key"
ON "ready_made_work_simulations"("cluster", "role", "variant_index");

-- CreateIndex
CREATE INDEX "ready_made_work_simulations_cluster_role_status_variant_index_idx"
ON "ready_made_work_simulations"("cluster", "role", "status", "variant_index");
