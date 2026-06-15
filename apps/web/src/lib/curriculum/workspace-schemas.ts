import { z } from "zod";

/** Partial update schema for StudentLessonWorkspace JSON columns.
 *  All fields are optional — only provided fields are written; others are untouched. */
export const workspaceUpdateSchema = z
  .object({
    journalContent: z.unknown().optional(),
    activityJournals: z.record(z.string(), z.unknown()).optional(),
    assessmentResponses: z.unknown().optional(),
    goalPlanData: z.unknown().optional(),
    activitySteps: z.unknown().optional(),
    careerSearchHistory: z.unknown().optional(),
    financialPlanData: z.unknown().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one workspace field must be provided.",
  });

export type WorkspaceUpdateBody = z.infer<typeof workspaceUpdateSchema>;
