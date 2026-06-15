-- CreateEnum
CREATE TYPE "DocScope" AS ENUM ('MASTER', 'ORG', 'CLASS');

-- CreateEnum
CREATE TYPE "UpdateKind" AS ENUM ('HUMAN', 'AI_INLINE', 'AI_ELEMENT', 'AI_WHOLESALE', 'SYSTEM');

-- CreateEnum
CREATE TYPE "BranchStatus" AS ENUM ('OPEN', 'MERGED', 'ABANDONED');

-- AlterTable
ALTER TABLE "curriculum_lessons" ADD COLUMN "doc_id" TEXT;

-- AlterTable
ALTER TABLE "class_curriculum_lessons" ADD COLUMN "doc_id" TEXT;

-- CreateTable
CREATE TABLE "curriculum_docs" (
    "id" TEXT NOT NULL,
    "scope" "DocScope" NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "parent_doc_id" TEXT,
    "parent_state_vector" BYTEA,
    "latest_state_vector" BYTEA NOT NULL,
    "latest_content_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculum_docs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_doc_updates" (
    "id" TEXT NOT NULL,
    "doc_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "update" BYTEA NOT NULL,
    "kind" "UpdateKind" NOT NULL,
    "author_id" TEXT,
    "summary" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curriculum_doc_updates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_doc_snapshots" (
    "id" TEXT NOT NULL,
    "doc_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "state_vector" BYTEA NOT NULL,
    "snapshot_blob" BYTEA NOT NULL,
    "content_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curriculum_doc_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_doc_versions" (
    "id" TEXT NOT NULL,
    "doc_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "name" TEXT NOT NULL,
    "state_vector" BYTEA NOT NULL,
    "author_id" TEXT,
    "summary" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curriculum_doc_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_doc_branches" (
    "id" TEXT NOT NULL,
    "doc_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parent_branch_id" TEXT,
    "forked_at_version" TEXT,
    "merged_into_id" TEXT,
    "merged_at" TIMESTAMP(3),
    "status" "BranchStatus" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curriculum_doc_branches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_lessons_doc_id_key" ON "curriculum_lessons"("doc_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_curriculum_lessons_doc_id_key" ON "class_curriculum_lessons"("doc_id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_docs_scope_target_type_target_id_key" ON "curriculum_docs"("scope", "target_type", "target_id");

-- CreateIndex
CREATE INDEX "curriculum_docs_parent_doc_id_idx" ON "curriculum_docs"("parent_doc_id");

-- CreateIndex
CREATE INDEX "curriculum_docs_target_type_target_id_idx" ON "curriculum_docs"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "curriculum_doc_updates_doc_id_branch_id_created_at_idx" ON "curriculum_doc_updates"("doc_id", "branch_id", "created_at");

-- CreateIndex
CREATE INDEX "curriculum_doc_snapshots_doc_id_branch_id_created_at_idx" ON "curriculum_doc_snapshots"("doc_id", "branch_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_doc_versions_doc_id_branch_id_name_key" ON "curriculum_doc_versions"("doc_id", "branch_id", "name");

-- CreateIndex
CREATE INDEX "curriculum_doc_versions_doc_id_branch_id_idx" ON "curriculum_doc_versions"("doc_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_doc_branches_doc_id_name_key" ON "curriculum_doc_branches"("doc_id", "name");

-- CreateIndex
CREATE INDEX "curriculum_doc_branches_doc_id_status_idx" ON "curriculum_doc_branches"("doc_id", "status");

-- AddForeignKey
ALTER TABLE "curriculum_docs" ADD CONSTRAINT "curriculum_docs_parent_doc_id_fkey" FOREIGN KEY ("parent_doc_id") REFERENCES "curriculum_docs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_doc_updates" ADD CONSTRAINT "curriculum_doc_updates_doc_id_fkey" FOREIGN KEY ("doc_id") REFERENCES "curriculum_docs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_doc_updates" ADD CONSTRAINT "curriculum_doc_updates_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "curriculum_doc_branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_doc_snapshots" ADD CONSTRAINT "curriculum_doc_snapshots_doc_id_fkey" FOREIGN KEY ("doc_id") REFERENCES "curriculum_docs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_doc_versions" ADD CONSTRAINT "curriculum_doc_versions_doc_id_fkey" FOREIGN KEY ("doc_id") REFERENCES "curriculum_docs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_doc_branches" ADD CONSTRAINT "curriculum_doc_branches_doc_id_fkey" FOREIGN KEY ("doc_id") REFERENCES "curriculum_docs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
