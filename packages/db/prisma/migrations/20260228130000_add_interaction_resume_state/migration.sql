ALTER TABLE "interaction_conversation_sessions"
ADD COLUMN "resume_state_json" JSONB,
ADD COLUMN "resume_state_updated_at" TIMESTAMP(3);
