-- AlterTable
ALTER TABLE "cv_analysis_sessions" ADD COLUMN "pdf_hash" TEXT;

-- CreateIndex
CREATE INDEX "cv_analysis_sessions_pdf_hash_idx" ON "cv_analysis_sessions"("pdf_hash");
