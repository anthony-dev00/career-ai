-- Add version pointer to ready-made catalog table
ALTER TABLE "ready_made_work_simulations"
ADD COLUMN "current_version_id" TEXT;

-- Create immutable versioned payload table for ready-made templates
CREATE TABLE "ready_made_work_simulation_versions" (
  "id" TEXT NOT NULL,
  "ready_made_id" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "schema_version" INTEGER NOT NULL DEFAULT 1,
  "payload" JSONB NOT NULL,
  "checksum" TEXT,
  "source_model" TEXT,
  "generated_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ready_made_work_simulation_versions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ready_made_work_simulations_current_version_id_key"
ON "ready_made_work_simulations"("current_version_id");

CREATE UNIQUE INDEX "ready_made_work_simulation_versions_ready_made_id_version_key"
ON "ready_made_work_simulation_versions"("ready_made_id", "version");

CREATE INDEX "ready_made_work_simulation_versions_ready_made_id_created_at_idx"
ON "ready_made_work_simulation_versions"("ready_made_id", "created_at");

ALTER TABLE "ready_made_work_simulation_versions"
ADD CONSTRAINT "ready_made_work_simulation_versions_ready_made_id_fkey"
FOREIGN KEY ("ready_made_id")
REFERENCES "ready_made_work_simulations"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

ALTER TABLE "ready_made_work_simulations"
ADD CONSTRAINT "ready_made_work_simulations_current_version_id_fkey"
FOREIGN KEY ("current_version_id")
REFERENCES "ready_made_work_simulation_versions"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;
