/*
  Warnings:

  - A unique constraint covering the columns `[token_hash]` on the table `password_reset_tokens` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[provider,email]` on the table `sso_identities` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "sso_identities_email_idx";

-- DropIndex
DROP INDEX "token_revocations_jti_idx";

-- AlterTable
ALTER TABLE "password_reset_tokens" ADD COLUMN     "token_hash" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "sso_identities_provider_email_key" ON "sso_identities"("provider", "email");
