import { z } from "zod";

// --- Main workflow input (from admin UI) ---
export const curriculumGeneratorInputSchema = z.object({
  templateSlug: z.string(),
  grade: z.number().int().min(6).max(12),
  unitOrders: z.array(z.number().int()).default([]),
  force: z.boolean().default(false),
  /** Explicit version number. If omitted, auto-increments. */
  version: z.number().int().positive().optional(),
  familySlug: z.string().default("36-weeks"),
  daysPerWeek: z.number().int().min(2).max(6).default(2),
  iddMode: z.boolean().default(false),
});

// --- Resolved input after loading template ---
export const lessonGenerationInputSchema = z.object({
  templateSlug: z.string(),
  grade: z.number().int().min(6).max(12),
  version: z.number().int().positive(),
  unitOrder: z.number().int(),
  unitName: z.string(),
  weekNumber: z.number().int(),
  weekTitle: z.string(),
  lessonOrder: z.number().int(),
  title: z.string(),
  objective: z.string(),
  teksCode: z.string(),
  teksObjective: z.string(),
  topic: z.string(),
  vocabulary: z.array(z.string()),
  durationMinutes: z.number().int(),
  reflectionPrompt: z.string(),
  toolType: z.string(),
  force: z.boolean(),
  familySlug: z.string(),
  daysPerWeek: z.number().int().min(2).max(6),
  iddMode: z.boolean(),
  teksContext: z.string().optional(),
});

export const prepareLessonsOutputSchema = z.array(lessonGenerationInputSchema);

// --- Lesson sub-workflow schemas ---
export const lessonWithMarkdownSchema = lessonGenerationInputSchema.extend({
  rawMarkdown: z.string(),
  // Aggregate duration (minutes) of all videos resolved for this lesson.
  // Populated by `generate-lesson-videos` step; 0 when no VIDEO directives
  // were present or all directive lookups failed.
  videoDurationMinutes: z.number().int().optional(),
});

export const lessonWithPlateJsonSchema = lessonWithMarkdownSchema.extend({
  instructionContent: z.array(z.unknown()),
});

export const lessonWorkflowResultSchema = z.object({
  unitOrder: z.number().int(),
  weekNumber: z.number().int(),
  lessonOrder: z.number().int(),
  title: z.string(),
  status: z.enum(["generated", "skipped", "error"]),
  filePath: z.string().nullable(),
  error: z.string().nullable(),
  durationMs: z.number().nullable(),
});

// --- Finalize schemas ---
export const curriculumGeneratorOutputSchema = z.object({
  templateSlug: z.string(),
  grade: z.number().int().min(6).max(12),
  version: z.number().int().positive(),
  totalLessons: z.number().int(),
  generated: z.number().int(),
  skipped: z.number().int(),
  failed: z.number().int(),
  errors: z.array(
    z.object({
      unit: z.number().int(),
      week: z.number().int(),
      lesson: z.number().int(),
      error: z.string(),
    }),
  ),
});
