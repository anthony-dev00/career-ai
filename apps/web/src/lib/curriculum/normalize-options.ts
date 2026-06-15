import type { QuestionOption } from "@/lib/curriculum/types";

/**
 * Raw option shape coming from the database JSON column.
 *
 * The AI quiz-generation pipeline stores `{ text, correct }` — no `id` and
 * `correct` instead of `isCorrect`. Teacher-edited questions may already have
 * the full `{ id, text, isCorrect }` shape. This normalizer handles both.
 */
interface RawOption {
  id?: string | null;
  text?: string;
  isCorrect?: boolean;
  correct?: boolean;
}

/**
 * Normalize raw option JSON from the database into the canonical
 * `QuestionOption` shape (`{ id, text, isCorrect }`).
 *
 * - Generates a deterministic ID when missing (questionId + index).
 * - Maps both `correct` and `isCorrect` fields.
 */
export function normalizeQuestionOptions(
  rawOptions: unknown,
  questionId: string,
): QuestionOption[] {
  if (!Array.isArray(rawOptions)) return [];

  return rawOptions
    .filter((opt): opt is RawOption => opt != null && typeof opt === "object")
    .map((opt: RawOption, idx: number) => ({
      id: opt.id ? String(opt.id) : `${questionId}-opt-${idx}`,
      text: String(opt.text ?? ""),
      isCorrect: Boolean(opt.isCorrect ?? opt.correct ?? false),
    }));
}

/**
 * Student-facing options: same as `normalizeQuestionOptions` but strips
 * `isCorrect` so the correct answer is never leaked to the client.
 */
export function normalizeStudentOptions(
  rawOptions: unknown,
  questionId: string,
): Array<{ id: string; text: string }> {
  return normalizeQuestionOptions(rawOptions, questionId).map(
    ({ id, text }) => ({ id, text }),
  );
}
