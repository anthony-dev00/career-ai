import { z } from "zod";

import {
  ChoiceSceneContentSchema,
  ClassifySceneContentSchema,
  InteractionSceneContentSchema,
} from "@/types/simulations/tasks";
import { MarkdownSchema as DescriptionMarkdownSchema } from "@/types/simulations/description-scene";

export type {
  ChoiceSceneContent,
  ClassifySceneContent,
  InteractionSceneContent,
} from "@/types/simulations/tasks";

export const SimulationSceneTypeEnum = z.enum([
  "CHOICE",
  "CLASSIFY",
  "INTERACTION",
  "DESCRIPTION",
]);

const ChoiceStageOutcomeSchema = z.object({
  isCorrect: z.boolean(),
  correctOptions: z.array(z.string()),
  correctOptionDetails: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
      }),
    )
    .optional(),
  selectedOptionIds: z.array(z.string()),
});

const SimulationSceneChoiceSchema = z.object({
  id: z.string(),
  sceneId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  helpTip: z.string().nullable(),
  content: ChoiceSceneContentSchema.nullable(),
  state: z
    .object({
      stageSelections: z.record(z.array(z.string())).optional(),
      stageOutcomes: z.record(ChoiceStageOutcomeSchema).optional(),
    })
    .nullable(),
});

const SimulationSceneClassifySchema = z.object({
  id: z.string(),
  sceneId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  helpTip: z.string().nullable(),
  content: ClassifySceneContentSchema.nullable(),
  state: z
    .object({
      placements: z.record(z.string().nullable()),
    })
    .nullable(),
});

const SimulationSceneInteractionSchema = z.object({
  id: z.string(),
  sceneId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  content: InteractionSceneContentSchema.nullable(),
});

const SimulationSceneDescriptionSchema = z.object({
  id: z.string(),
  sceneId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  markdown: DescriptionMarkdownSchema.nullable(),
});

const SimulationSceneProgressSchema = z.object({
  completed: z.boolean(),
  completedAt: z.string().nullable(),
});

export const SimulationSceneStateSchema = z.object({
  id: z.string(),
  taskId: z.string(),
  type: SimulationSceneTypeEnum,
  title: z.string().nullable(),
  description: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  choice: SimulationSceneChoiceSchema.nullable(),
  classify: SimulationSceneClassifySchema.nullable(),
  interaction: SimulationSceneInteractionSchema.nullable(),
  descriptionDocument: SimulationSceneDescriptionSchema.nullable(),
  progress: SimulationSceneProgressSchema.nullable(),
});

export const SimulationTaskStateSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  name: z.string().nullable(),
  description: z.string().nullable(),
  goal: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  scenes: z.array(SimulationSceneStateSchema),
});

export const SimulationSessionCoreSchema = z.object({
  id: z.string(),
  cluster: z.string().nullable(),
  role: z.string().nullable(),
  name: z.string().nullable(),
  description: z.string().nullable(),
  goal: z.string().nullable(),
  overallScore: z.number().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const SimulationStatusSchema = z.object({
  phase: z.enum([
    "idle",
    "session",
    "tasks",
    "scenes",
    "completed",
    "paused",
    "error",
  ]),
  message: z.string().nullable(),
});

export const SimulationGenerationStateSchema = z.object({
  session: SimulationSessionCoreSchema,
  tasks: z.array(SimulationTaskStateSchema),
  status: SimulationStatusSchema,
});

export type SimulationSceneState = z.infer<typeof SimulationSceneStateSchema>;
export type SimulationTaskState = z.infer<typeof SimulationTaskStateSchema>;
export type SimulationSessionCore = z.infer<typeof SimulationSessionCoreSchema>;
export type SimulationStatus = z.infer<typeof SimulationStatusSchema>;
export type SimulationGenerationState = z.infer<
  typeof SimulationGenerationStateSchema
>;
export type SimulationSceneDescriptionState = z.infer<
  typeof SimulationSceneDescriptionSchema
>;
export type SimulationSceneProgressState = z.infer<
  typeof SimulationSceneProgressSchema
>;
