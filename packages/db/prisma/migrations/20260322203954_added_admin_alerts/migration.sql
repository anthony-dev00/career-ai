/*
  Warnings:

  - You are about to drop the column `credits_monthly` on the `credit_pools` table. All the data in the column will be lost.
  - You are about to drop the column `last_reset_at` on the `credit_pools` table. All the data in the column will be lost.
  - You are about to drop the column `next_reset_at` on the `credit_pools` table. All the data in the column will be lost.
  - You are about to drop the column `last_reset_at` on the `organization_members` table. All the data in the column will be lost.
  - You are about to drop the column `monthly_cap_credits` on the `organization_members` table. All the data in the column will be lost.
  - You are about to drop the column `period_credits_used` on the `organization_members` table. All the data in the column will be lost.
  - You are about to drop the column `period_fractional_units` on the `organization_members` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "alert_type" AS ENUM ('POOL_THRESHOLD', 'USER_ANOMALY', 'CONTRACT_EXPIRY', 'BURN_RATE', 'POOL_EXHAUSTED');

-- CreateEnum
CREATE TYPE "alert_severity" AS ENUM ('INFO', 'WARNING', 'CRITICAL');

-- CreateEnum
CREATE TYPE "alert_status" AS ENUM ('ACTIVE', 'DISMISSED', 'RESOLVED');

-- AlterTable
ALTER TABLE "credit_pools" DROP COLUMN "credits_monthly",
DROP COLUMN "last_reset_at",
DROP COLUMN "next_reset_at",
ADD COLUMN     "credits_total" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "organization_members" DROP COLUMN "last_reset_at",
DROP COLUMN "monthly_cap_credits",
DROP COLUMN "period_credits_used",
DROP COLUMN "period_fractional_units",
ADD COLUMN     "daily_session_limits_override" JSONB,
ADD COLUMN     "fractional_units" JSONB,
ADD COLUMN     "max_concurrent_sessions_override" INTEGER,
ADD COLUMN     "suspended" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "daily_session_limits" JSONB,
ADD COLUMN     "max_concurrent_sessions" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'UTC';

-- CreateTable
CREATE TABLE "usage_alerts" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT,
    "alert_type" "alert_type" NOT NULL,
    "severity" "alert_severity" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "metadata" JSONB,
    "status" "alert_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dismissed_at" TIMESTAMP(3),
    "dismissed_by" TEXT,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "usage_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_audit_logs" (
    "id" TEXT NOT NULL,
    "admin_id" TEXT NOT NULL,
    "organization_id" TEXT,
    "action" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "usage_alerts_organization_id_status_idx" ON "usage_alerts"("organization_id", "status");

-- CreateIndex
CREATE INDEX "usage_alerts_organization_id_alert_type_idx" ON "usage_alerts"("organization_id", "alert_type");

-- CreateIndex
CREATE INDEX "admin_audit_logs_organization_id_created_at_idx" ON "admin_audit_logs"("organization_id", "created_at");

-- AddForeignKey
ALTER TABLE "usage_alerts" ADD CONSTRAINT "usage_alerts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "admin_audit_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
