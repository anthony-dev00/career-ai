-- AlterTable
ALTER TABLE "interaction_conversation_turns" ADD COLUMN     "hint_items" JSONB,
ADD COLUMN     "hint_text" TEXT;
