-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('OWNER', 'ADMIN', 'CONTENT_MANAGER', 'ACCOUNT_MANAGER', 'SUPPORT');

-- CreateEnum
CREATE TYPE "AdminStatus" AS ENUM ('ACTIVE', 'DEACTIVATED');

-- AlterTable
ALTER TABLE "admins" ADD COLUMN     "role" "AdminRole" NOT NULL DEFAULT 'OWNER',
ADD COLUMN     "status" "AdminStatus" NOT NULL DEFAULT 'ACTIVE';

-- CreateTable
CREATE TABLE "admin_organization_assignments" (
    "id" TEXT NOT NULL,
    "admin_id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assigned_by_admin_id" TEXT,

    CONSTRAINT "admin_organization_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admin_organization_assignments_admin_id_idx" ON "admin_organization_assignments"("admin_id");

-- CreateIndex
CREATE INDEX "admin_organization_assignments_organization_id_idx" ON "admin_organization_assignments"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "admin_organization_assignments_admin_id_organization_id_key" ON "admin_organization_assignments"("admin_id", "organization_id");

-- AddForeignKey
ALTER TABLE "admin_organization_assignments" ADD CONSTRAINT "admin_organization_assignments_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_organization_assignments" ADD CONSTRAINT "admin_organization_assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_organization_assignments" ADD CONSTRAINT "admin_organization_assignments_assigned_by_admin_id_fkey" FOREIGN KEY ("assigned_by_admin_id") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;
