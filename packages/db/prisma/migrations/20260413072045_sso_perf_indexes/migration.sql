-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SsoAuditEvent" ADD VALUE 'CERT_EXPIRING_SOON';
ALTER TYPE "SsoAuditEvent" ADD VALUE 'BACKCHANNEL_LOGOUT_RECEIVED';
ALTER TYPE "SsoAuditEvent" ADD VALUE 'BACKCHANNEL_LOGOUT_PROCESSED';
ALTER TYPE "SsoAuditEvent" ADD VALUE 'BACKCHANNEL_LOGOUT_FAILED';

-- DropIndex
DROP INDEX "sso_domains_organization_id_idx";

-- CreateIndex
CREATE INDEX "scim_group_members_user_id_idx" ON "scim_group_members"("user_id");

-- CreateIndex
CREATE INDEX "sso_domains_organization_id_domain_idx" ON "sso_domains"("organization_id", "domain");
