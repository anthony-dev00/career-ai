CREATE TABLE "cv_builder_drafts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "title" TEXT,
    "doc" JSONB NOT NULL,
    "section_completion" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cv_builder_drafts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cv_builder_drafts_user_id_session_id_key" ON "cv_builder_drafts"("user_id", "session_id");

CREATE INDEX "cv_builder_drafts_user_id_updated_at_idx" ON "cv_builder_drafts"("user_id", "updated_at");

ALTER TABLE "cv_builder_drafts"
ADD CONSTRAINT "cv_builder_drafts_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
