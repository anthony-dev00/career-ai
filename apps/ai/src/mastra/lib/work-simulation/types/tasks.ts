import { z } from "zod";

import { MarkdownSchema as DescriptionMarkdownSchema } from "./description-scene";

const MAX_TASKS = 6;
const MAX_SCENES_PER_TASK = 8;

export const RUBRIC_KEY_OPTIONS = [
  "accuracy",
  "procedure",
  "compliance",
  "communication",
  "speed",
  "empathy",
  "analysis",
  "judgment",
] as const;

export const RubricKeyEnum = z.enum(RUBRIC_KEY_OPTIONS);
export type RubricKey = (typeof RUBRIC_KEY_OPTIONS)[number];

export const TaskDifficultyEnum = z.enum([
  "foundation",
  "intermediate",
  "advanced",
  "expert",
]);
export type TaskDifficulty = z.infer<typeof TaskDifficultyEnum>;

export const ChoiceSceneOptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  image: z.string().nullable(),
});

export const ChoiceSceneStageSchema = z.object({
  id: z.string(),
  question: z.string(),
  options: z.array(ChoiceSceneOptionSchema),
  allowUnsure: z.boolean().nullable(),
  mode: z.enum(["single", "multi"]).nullable(),
  correctOptionIds: z.array(z.string()),
  initialSelectedOptionIds: z.array(z.string()),
});

export const ChoiceSceneContentSchema = z.object({
  helpTip: z.string().nullable(),
  stages: z.array(ChoiceSceneStageSchema),
});
export type ChoiceSceneContent = z.infer<typeof ChoiceSceneContentSchema>;

export const ChoiceSceneSchema = z.object({
  id: z.string(),
  type: z.literal("CHOICE"),
  title: z.string(),
  description: z.string(),
  content: ChoiceSceneContentSchema,
});
export type ChoiceScene = z.infer<typeof ChoiceSceneSchema>;

export const ClassifySceneBinSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  color: z.string().nullable(),
  bgColor: z.string().nullable(),
  borderColor: z.string().nullable(),
});

export const ClassifySceneItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  image: z.string().nullable(),
  binId: z.string().nullable(),
});

export const ClassifySceneContentSchema = z.object({
  helpTip: z.string().nullable(),
  labels: z
    .object({
      itemsHeading: z.string().nullable(),
      submitTitle: z.string().nullable(),
      emptyStateMessage: z.string().nullable(),
    })
    .nullable(),
  bins: z.array(ClassifySceneBinSchema),
  items: z.array(ClassifySceneItemSchema),
});
export type ClassifySceneContent = z.infer<typeof ClassifySceneContentSchema>;

export const ClassifySceneSchema = z.object({
  id: z.string(),
  type: z.literal("CLASSIFY"),
  title: z.string(),
  description: z.string(),
  content: ClassifySceneContentSchema,
});
export type ClassifyScene = z.infer<typeof ClassifySceneSchema>;

export const InteractionSceneVoiceSchema = z.object({
  voiceId: z.string().nullable(),
  modelId: z.string().nullable(),
  cadence: z.string().nullable(),
  energy: z.string().nullable(),
});

export const InteractionSceneObjectiveSchema = z.object({
  id: z.string().nullable(),
  label: z.string(),
  description: z.string().nullable(),
  completionSignal: z.string().nullable(),
});

export const InteractionSceneRubricItemSchema = z.object({
  id: z.string().nullable(),
  key: z.string(),
  weight: z.number().positive(),
  description: z.string(),
});

const InteractionSceneContentBaseSchema = z.object({
  persona: z.object({
    name: z.string(),
    role: z.string().nullable(),
    style: z.string().nullable(),
    voice: InteractionSceneVoiceSchema.nullable(),
  }),
  briefing: z.object({
    opening: z.string(),
    summary: z.string().nullable(),
    setting: z.string().nullable(),
  }),
  objectives: z.array(InteractionSceneObjectiveSchema),
  rubric: z.array(InteractionSceneRubricItemSchema),
  rubricMeta: z.object({
    count: z.number().int().nonnegative(),
  }),
  limits: z.object({
    maxTurns: z.number().int().positive(),
    maxDurationSec: z.number().int().positive(),
  }),
  readingLevel: z.string().nullable(),
  difficulty: z.string().nullable(),
});

export type InteractionSceneContent = z.infer<
  typeof InteractionSceneContentBaseSchema
>;

export const InteractionSceneContentSchema = InteractionSceneContentBaseSchema;

export const InteractionSceneSchema = z.object({
  id: z.string(),
  type: z.literal("INTERACTION"),
  title: z.string(),
  description: z.string(),
  content: InteractionSceneContentSchema,
});
export type InteractionScene = z.infer<typeof InteractionSceneSchema>;

export const DescriptionSceneContentSchema = DescriptionMarkdownSchema;

export const DescriptionSceneSchema = z.object({
  id: z.string(),
  type: z.literal("DESCRIPTION"),
  title: z.string(),
  description: z.string(),
  content: DescriptionSceneContentSchema,
});
export type DescriptionScene = z.infer<typeof DescriptionSceneSchema>;

export const SimulationSceneSchema = z.discriminatedUnion("type", [
  ChoiceSceneSchema,
  ClassifySceneSchema,
  InteractionSceneSchema,
  DescriptionSceneSchema,
]);
export type SimulationScene = z.infer<typeof SimulationSceneSchema>;

export const SimulationTaskSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  goal: z.string().nullable(),
  scenes: z.array(SimulationSceneSchema),
});
export type SimulationTask = z.infer<typeof SimulationTaskSchema>;

export const JobSimulationSchema = z.object({
  id: z.string(),
  role: z.string(),
  cluster: z.string(),
  name: z.string().nullable(),
  description: z.string().nullable(),
  goal: z.string().nullable(),
  difficulty: TaskDifficultyEnum.nullable(),
  tags: z.array(z.string()).nullable().default([]),
  seed: z.number().int().nullable(),
  tasks: z.array(SimulationTaskSchema),
});
export type JobSimulation = z.infer<typeof JobSimulationSchema>;
