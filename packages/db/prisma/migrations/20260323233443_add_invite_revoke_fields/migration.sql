-- AlterTable
ALTER TABLE "user_invites" ADD COLUMN     "revoked_at" TIMESTAMP(3),
ADD COLUMN     "revoked_by_admin_id" TEXT;

-- AddForeignKey
ALTER TABLE "user_invites" ADD CONSTRAINT "user_invites_revoked_by_admin_id_fkey" FOREIGN KEY ("revoked_by_admin_id") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;
