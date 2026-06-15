-- AlterTable
ALTER TABLE "student_portfolio_items" ADD COLUMN     "interview_session_id" TEXT,
ADD COLUMN     "simulation_run_id" TEXT;

-- AddForeignKey
ALTER TABLE "peer_review_assignments" ADD CONSTRAINT "peer_review_assignments_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "peer_review_assignments" ADD CONSTRAINT "peer_review_assignments_reviewee_id_fkey" FOREIGN KEY ("reviewee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
