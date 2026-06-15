-- AlterTable
ALTER TABLE "sso_identities" ADD COLUMN     "session_index" TEXT;

-- CreateIndex
CREATE INDEX "sso_identities_provider_session_index_idx" ON "sso_identities"("provider", "session_index");
