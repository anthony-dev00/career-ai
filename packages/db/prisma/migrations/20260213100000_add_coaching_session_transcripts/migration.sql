CREATE TABLE "coaching_session_transcripts" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "transcript" TEXT,
    "transcript_data" JSONB,
    "is_final" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coaching_session_transcripts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "coaching_session_transcripts_session_id_version_key"
ON "coaching_session_transcripts"("session_id", "version");

CREATE INDEX "coaching_session_transcripts_session_id_created_at_idx"
ON "coaching_session_transcripts"("session_id", "created_at");

ALTER TABLE "coaching_session_transcripts"
ADD CONSTRAINT "coaching_session_transcripts_session_id_fkey"
FOREIGN KEY ("session_id") REFERENCES "coaching_sessions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
