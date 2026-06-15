-- AlterEnum
ALTER TYPE "SsoAuditEvent" ADD VALUE 'POOL_CONFIG_UPDATED';

-- AlterTable
ALTER TABLE "user_profiles" ADD COLUMN     "dashboard_tour_completed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "dashboard_tour_completed_at" TIMESTAMPTZ(3);
