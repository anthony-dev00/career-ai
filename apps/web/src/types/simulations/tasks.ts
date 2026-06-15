import { z } from "zod";

import {
  MarkdownSchema as DescriptionMarkdownSchema,
  type Markdown as DescriptionMarkdown,
} from "@/types/simulations/description-scene";
import { extractCorrectOptionIds } from "@/lib/simulation/generation/correct-options";

const MAX_TASKS = 4;
const MAX_SCENES_PER_TASK = 4;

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
  id: z.string().min(1),
  label: z.string(),
  image: z.string().nullable(),
});

const RawChoiceSceneStageSchema = z.object({
  id: z.string(),
  question: z.string(),
  options: z.array(ChoiceSceneOptionSchema).min(2).max(5),
  allowUnsure: z.boolean().nullable(),
  mode: z.enum(["single", "multi"]).nullable(),
  correctOptionIds: z
    .array(z.string().min(1))
    .length(1, "Choice scenes require exactly one correct option."),
  initialSelectedOptionIds: z.array(z.string()).optional().default([]),
});

export const ChoiceSceneStageSchema = z.preprocess((value) => {
  if (!value || typeof value !== "object") {
    return value;
  }
  const stage = value as Record<string, unknown>;
  const provided = stage["correctOptionIds"];
  const hasValidArray =
    Array.isArray(provided) &&
    provided.length > 0 &&
    provided.every((entry) => typeof entry === "string");
  if (hasValidArray) {
    return value;
  }
  const derived = extractCorrectOptionIds(stage);
  if (derived.length > 0) {
    return {
      ...stage,
      correctOptionIds: derived,
    };
  }
  return value;
}, RawChoiceSceneStageSchema);

export const ChoiceSceneContentSchema = z.object({
  helpTip: z.string().nullable(),
  stages: z.array(ChoiceSceneStageSchema).min(1).max(3),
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
  bins: z.array(ClassifySceneBinSchema).min(2),
  items: z.array(ClassifySceneItemSchema).min(3),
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

export const InteractionSceneContentSchema = z.object({
  persona: z.object({
    name: z.string(),
    role: z.string().nullable(),
    style: z.string().nullable(),
    voice: InteractionSceneVoiceSchema.nullable(),
  }),
  briefing: z.object({
    opening: z.string(),
    summary: z.string().nullable().default(null),
    setting: z.string().nullable(),
  }),
  objectives: z.array(InteractionSceneObjectiveSchema).min(1),
  rubric: z.array(InteractionSceneRubricItemSchema).nullable().default([]),
  rubricMeta: z
    .object({
      count: z.number().int().nonnegative(),
    })
    .nullable()
    .optional(),
  limits: z
    .object({
      maxTurns: z.number().int().positive(),
      maxDurationSec: z.number().int().positive(),
    })
    .nullable(),
  readingLevel: z.string().nullable(),
  difficulty: z.string().nullable(),
});
export type InteractionSceneContent = z.infer<
  typeof InteractionSceneContentSchema
>;

export const InteractionSceneSchema = z.object({
  id: z.string(),
  type: z.literal("INTERACTION"),
  title: z.string(),
  description: z.string(),
  content: InteractionSceneContentSchema,
});
export type InteractionScene = z.infer<typeof InteractionSceneSchema>;

export const DescriptionSceneContentSchema = DescriptionMarkdownSchema;
export type DescriptionSceneContent = DescriptionMarkdown;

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
  scenes: z.array(SimulationSceneSchema).min(1).max(MAX_SCENES_PER_TASK),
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
  tasks: z.array(SimulationTaskSchema).min(1).max(MAX_TASKS),
});
export type JobSimulation = z.infer<typeof JobSimulationSchema>;
