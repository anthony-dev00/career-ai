-- CreateEnum
CREATE TYPE "BillingModel" AS ENUM ('INDIVIDUAL', 'POOLED');

-- CreateEnum
CREATE TYPE "OverdraftPolicy" AS ENUM ('SOFT', 'HARD');

-- AlterTable
ALTER TABLE "credit_transactions" ADD COLUMN     "member_id" TEXT,
ADD COLUMN     "organization_id" TEXT,
ADD COLUMN     "pool_snapshot" INTEGER,
ALTER COLUMN "wallet_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "organization_members" ADD COLUMN     "last_reset_at" TIMESTAMP(3),
ADD COLUMN     "monthly_cap_credits" INTEGER,
ADD COLUMN     "period_credits_used" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "period_fractional_units" JSONB;

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "billing_model" "BillingModel" NOT NULL DEFAULT 'INDIVIDUAL';

-- CreateTable
CREATE TABLE "credit_pools" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "credits_monthly" INTEGER NOT NULL DEFAULT 0,
    "credits_used" INTEGER NOT NULL DEFAULT 0,
    "bonus_credits" INTEGER NOT NULL DEFAULT 0,
    "overdraft_policy" "OverdraftPolicy" NOT NULL DEFAULT 'SOFT',
    "last_reset_at" TIMESTAMP(3),
    "next_reset_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credit_pools_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "credit_pools_organization_id_key" ON "credit_pools"("organization_id");

-- CreateIndex
CREATE INDEX "credit_transactions_organization_id_created_at_idx" ON "credit_transactions"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "credit_transactions_member_id_created_at_idx" ON "credit_transactions"("member_id", "created_at");

-- AddForeignKey
ALTER TABLE "credit_pools" ADD CONSTRAINT "credit_pools_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_transactions" ADD CONSTRAINT "credit_transactions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_transactions" ADD CONSTRAINT "credit_transactions_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "organization_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;
