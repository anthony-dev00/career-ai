-- CreateTable
CREATE TABLE "curriculum_doc_integrity_alerts" (
    "id" TEXT NOT NULL,
    "doc_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "expected_hash" TEXT NOT NULL,
    "actual_hash" TEXT NOT NULL,
    "update_count" INTEGER NOT NULL,
    "checked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),
    "resolved_by" TEXT,
    "resolved_note" TEXT,

    CONSTRAINT "curriculum_doc_integrity_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "curriculum_doc_integrity_alerts_doc_id_resolved_at_idx" ON "curriculum_doc_integrity_alerts"("doc_id", "resolved_at");

-- CreateIndex
CREATE INDEX "curriculum_doc_integrity_alerts_checked_at_idx" ON "curriculum_doc_integrity_alerts"("checked_at");
