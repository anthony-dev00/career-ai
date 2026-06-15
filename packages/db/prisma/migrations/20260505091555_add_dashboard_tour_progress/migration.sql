-- AlterTable
ALTER TABLE "user_profiles" ADD COLUMN     "dashboard_tour_started_at" TIMESTAMPTZ(3),
ADD COLUMN     "dashboard_tour_step" INTEGER NOT NULL DEFAULT 0;
