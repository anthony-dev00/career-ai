import { z } from "zod";

export const questionAnswerSchema = z.object({
  questionId: z.string().min(1),
  selectedOptionId: z.string().min(1),
});

export const quizSubmitSchema = z.object({
  answers: z.array(questionAnswerSchema).min(1),
});

export const testSubmitSchema = z.object({
  answers: z.array(questionAnswerSchema).min(1),
});

export const enrollRequestSchema = z.object({
  templateId: z.string().min(1),
  /** Grade to clone (6–12). When provided, only that grade's lessons + assessments are cloned. */
  grade: z.number().int().min(6).max(12).optional(),
});

export const lessonCompleteSchema = z.object({
  reflection: z.string().optional(),
  toolSessionId: z.string().optional(),
  toolType: z
    .enum(["CV_ANALYSIS", "AI_INTERVIEW", "SPEECH_COACH", "WORK_SIMULATION"])
    .optional(),
  score: z.number().min(0).max(100).nullable().optional(),
});

/**
 * Optional attribution for edits that originated from an AI flow. When
 * present on a lesson PATCH, the resulting CurriculumDocUpdate is tagged
 * with the given `kind` (default HUMAN) and `summary` so the audit trail
 * reflects which tier produced the change.
 */
export const editAttributionSchema = z.object({
  kind: z
    .enum(["HUMAN", "AI_INLINE", "AI_ELEMENT", "AI_WHOLESALE"])
    .optional(),
  summary: z.string().max(2000).optional(),
});

export const teacherEditLessonSchema = z.object({
  title: z.string().min(1).optional(),
  objective: z.string().optional(),
  instructionContent: z.array(z.unknown()).nullable().optional(),
  reflectionPrompt: z.string().optional(),
  vocabulary: z.array(z.string()).optional(),
  attribution: editAttributionSchema.optional(),
});

export const questionOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  isCorrect: z.boolean(),
});

export const questionOptionsSchema = z.array(questionOptionSchema).min(2).max(4);

export const teacherEditQuestionSchema = z.object({
  questionText: z.string().min(1).optional(),
  options: z.array(questionOptionSchema).min(2).max(4).optional(),
  explanation: z.string().optional(),
});

// --- Client-side validation helpers ---

export function validateQuestionEdit(
  questionText: string,
  options: { text: string; isCorrect: boolean }[],
): string | null {
  if (!questionText.trim()) return "Question text is required.";
  if (options.some((o) => !o.text.trim())) return "All options must have text.";
  const correctCount = options.filter((o) => o.isCorrect).length;
  if (correctCount === 0) return "One option must be marked as correct.";
  if (correctCount > 1) return "Only one option can be marked as correct.";
  return null;
}

// --- Class CRUD Schemas ---

export const createClassSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
});

export const updateClassSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(1000).optional(),
  startsAt: z.string().datetime().nullable().optional(),
});

export const addStudentsSchema = z
  .object({
    studentIds: z.array(z.string().min(1)).optional(),
    emails: z.array(z.string().email()).optional(),
  })
  .refine((data) => data.studentIds?.length || data.emails?.length, {
    message: "At least one of studentIds or emails must be provided",
  })
  .refine(
    (data) => (data.studentIds?.length ?? 0) + (data.emails?.length ?? 0) <= 100,
    { message: "Total number of students per request cannot exceed 100" },
  );

export const joinCodeRedeemSchema = z.object({
  code: z
    .string()
    .length(6)
    .regex(/^[A-Z0-9]{6}$/, "Code must be 6 uppercase alphanumeric characters"),
});

// --- Subscription Schemas ---

export const subscribeSchema = z.object({
  templateId: z.string().min(1),
});

export const unsubscribeSchema = z.object({
  templateId: z.string().min(1),
});

// --- Enhanced Create Class Schema ---

export const createClassWithTemplateSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  templateId: z.string().min(1).optional(),
  grade: z.number().int().min(6).max(12).optional(),
  startsAt: z.string().datetime().nullable().optional(),
}).refine(
  (data) => {
    if (data.grade != null && !data.templateId) return false;
    return true;
  },
  { message: "Grade requires a template to be selected", path: ["grade"] },
);
