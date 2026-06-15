-- AlterTable
ALTER TABLE "ready_made_work_simulations" ADD COLUMN     "has_image" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "image_url" TEXT;
