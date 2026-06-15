-- AddColumn
-- Nullable for backfill compatibility — pre-launch existing rows stay NULL.
-- New sessions populate organization_id from CurrentOrganizationContext at
-- create time (apps/service voice worker). When all rows have a value
-- post-launch, follow up with an ALTER COLUMN ... SET NOT NULL migration.
ALTER TABLE "interaction_conversation_sessions"
  ADD COLUMN "organization_id" TEXT;

-- CreateIndex
-- Enables per-org queries: e.g. SUM(voice.session.cost_usd) WHERE
-- organization_id = '<org>'. Cardinality is bounded by org count.
CREATE INDEX "interaction_conversation_sessions_organization_id_idx"
  ON "interaction_conversation_sessions"("organization_id");
