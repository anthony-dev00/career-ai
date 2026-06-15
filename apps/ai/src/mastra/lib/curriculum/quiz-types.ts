/**
 * Types for the quiz/test generation pipeline.
 */

/** Summary of a lesson used as context for question generation. */
export interface LessonSummary {
  title: string;
  objective: string;
  teksCode: string;
  vocabulary: string[];
  topic: string;
  /** The full lesson body text — extracted from instructionContent or rawMarkdown. */
  contentText: string;
}

/** Input to the quiz/test generation workflow. */
export interface QuizGenerationInput {
  templateSlug: string;
  familySlug: string;
  daysPerWeek: number;
  grade: number;
  version: number;
  unitOrder: number;
  unitName: string;
  weekNumber: number;
  weekTitle: string;
  type: "quiz" | "test";
  lessons: LessonSummary[];
  force: boolean;
  iddMode: boolean;
}

/** Shape of a single generated question before DB persistence. */
export interface GeneratedQuestion {
  questionText: string;
  options: QuestionOption[];
  explanation: string;
  teksCode: string;
  /**
   * Optional illustration. Present only when the LLM decided an image
   * would genuinely improve the question. `null`/omitted means no image.
   */
  image?: QuestionImage | null;
}

/** An optional illustration attached to a quiz or test question. */
export interface QuestionImage {
  url: string;
  description: string;
}

/** A single option in a multiple-choice question. */
export interface QuestionOption {
  text: string;
  correct: boolean;
}

/** Result from the quiz generation workflow. */
export interface QuizGenerationResult {
  templateSlug: string;
  grade: number;
  unitOrder: number;
  weekNumber: number;
  type: "quiz" | "test";
  questionCount: number;
  status: "generated" | "skipped" | "error";
  error: string | null;
}
