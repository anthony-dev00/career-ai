-- AlterTable
ALTER TABLE "class_curriculum_lessons" ADD COLUMN     "video_duration_minutes" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "duration_minutes" SET DEFAULT 50;

-- AlterTable
ALTER TABLE "curriculum_lessons" ADD COLUMN     "video_duration_minutes" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "duration_minutes" SET DEFAULT 50;

-- CreateTable
CREATE TABLE "curriculum_video_caches" (
    "id" TEXT NOT NULL,
    "query_hash" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "grade" INTEGER NOT NULL,
    "idd_mode" BOOLEAN NOT NULL,
    "video_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "channel_name" TEXT NOT NULL,
    "duration_sec" INTEGER NOT NULL,
    "has_captions" BOOLEAN NOT NULL,
    "picked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curriculum_video_caches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_video_blocks" (
    "id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "doc_id" TEXT NOT NULL,
    "plate_node_id" TEXT NOT NULL,
    "video_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "channel_name" TEXT NOT NULL,
    "duration_sec" INTEGER NOT NULL,
    "picked_by" TEXT NOT NULL,
    "picked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_available" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "lesson_video_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_video_caches_query_hash_key" ON "curriculum_video_caches"("query_hash");

-- CreateIndex
CREATE INDEX "curriculum_video_caches_video_id_idx" ON "curriculum_video_caches"("video_id");

-- CreateIndex
CREATE INDEX "lesson_video_blocks_lesson_id_idx" ON "lesson_video_blocks"("lesson_id");

-- CreateIndex
CREATE INDEX "lesson_video_blocks_video_id_idx" ON "lesson_video_blocks"("video_id");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_video_blocks_doc_id_plate_node_id_key" ON "lesson_video_blocks"("doc_id", "plate_node_id");

-- AddForeignKey
ALTER TABLE "lesson_video_blocks" ADD CONSTRAINT "lesson_video_blocks_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "curriculum_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_video_blocks" ADD CONSTRAINT "lesson_video_blocks_doc_id_fkey" FOREIGN KEY ("doc_id") REFERENCES "curriculum_docs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

