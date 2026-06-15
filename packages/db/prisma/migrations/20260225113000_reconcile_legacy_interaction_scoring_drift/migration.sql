-- Reconcile environments where legacy interaction scoring tables/enums were
-- recreated outside Prisma migrations (for example by SQLAlchemy create_all).
--
-- This migration is intentionally idempotent (`IF EXISTS`) and protects prod
-- data by failing if any legacy tables still contain rows.

DO $$
DECLARE
  audio_count BIGINT := 0;
  progress_count BIGINT := 0;
  transcript_count BIGINT := 0;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'interaction_audio_scores'
  ) THEN
    EXECUTE 'SELECT count(*) FROM "interaction_audio_scores"' INTO audio_count;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'interaction_score_progress'
  ) THEN
    EXECUTE 'SELECT count(*) FROM "interaction_score_progress"' INTO progress_count;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'interaction_transcript_scores'
  ) THEN
    EXECUTE 'SELECT count(*) FROM "interaction_transcript_scores"' INTO transcript_count;
  END IF;

  IF audio_count > 0 OR progress_count > 0 OR transcript_count > 0 THEN
    RAISE EXCEPTION
      'Refusing to drop legacy interaction scoring tables because they contain data (audio=% progress=% transcript=%). Review and migrate data before applying this reconciliation migration.',
      audio_count, progress_count, transcript_count;
  END IF;
END $$;

DROP TABLE IF EXISTS "interaction_audio_scores";
DROP TABLE IF EXISTS "interaction_transcript_scores";
DROP TABLE IF EXISTS "interaction_score_progress";

DROP TYPE IF EXISTS "InteractionAudioScoreStatus";
DROP TYPE IF EXISTS "InteractionTranscriptScoreStatus";
DROP TYPE IF EXISTS "InteractionScoreStage";
DROP TYPE IF EXISTS "InteractionScoreStatus";
