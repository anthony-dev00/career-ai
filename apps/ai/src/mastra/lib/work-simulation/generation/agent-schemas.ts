import { z } from "zod";

import {
  choiceSceneInput,
  classifySceneInput,
  descriptionSceneInput,
} from "../../../tools/work-simulation/schemas";
import { interactionContentInputSchema } from "./interaction-content";
import { InteractionSceneContentSchema } from "../types/tasks";

const requiredString = z.string();
const requiredStringArray = z.array(z.string());

const sessionPlanSchema = z
  .object({
    name: z.string().trim(),
    description: z.string().trim(),
    goal: z.string(),
  })
  .strict();

const taskRetrievalPlanSchema = z
  .object({
    pdfQueries: requiredStringArray,
    imageQueries: requiredStringArray,
  })
  .strict();

const taskDescriptionPlanSchema = z
  .object({
    rolePurpose: requiredString,
    dayInLifeMoments: requiredStringArray,
    walkthroughSteps: requiredStringArray,
    exampleScenarioSeed: requiredString,
    focusPoints: requiredStringArray,
    vocabulary: requiredStringArray,
    referenceFacts: requiredStringArray,
    questionThemes: requiredStringArray,
  })
  .strict();

const taskChoicePlanSchema = z
  .object({
    decisionFocus: requiredString,
    stageGoals: requiredStringArray,
  })
  .strict();

const taskClassifyPlanSchema = z
  .object({
    binThemes: requiredStringArray,
    artifactFocus: requiredString,
  })
  .strict();

const taskInteractionPlanSchema = z
  .object({
    personaRole: requiredString,
    scenario: requiredString,
    objectives: requiredStringArray,
  })
  .strict();

export const plannedTaskSchema = z
  .object({
    reference: requiredString,
    name: requiredString,
    description: requiredString,
    goal: requiredString,
    retrieval: taskRetrievalPlanSchema,
    descriptionPlan: taskDescriptionPlanSchema,
    choicePlan: taskChoicePlanSchema,
    classifyPlan: taskClassifyPlanSchema,
    interactionPlan: taskInteractionPlanSchema,
  })
  .strict();

function buildTaskPlanArraySchema(_taskCount: number) {
  return z.array(plannedTaskSchema);
}

export function createWorkSimulationPlanSchema(taskCount: number) {
  return z
    .object({
      session: sessionPlanSchema,
      tasks: buildTaskPlanArraySchema(taskCount),
      completionSummary: requiredString,
    })
    .strict();
}

export const workSimulationPlanSchema = z
  .object({
    session: sessionPlanSchema,
    tasks: z.array(plannedTaskSchema),
    completionSummary: requiredString,
  })
  .strict();

export const descriptionSceneDraftSchema = descriptionSceneInput
  .pick({
    title: true,
    description: true,
    markdown: true,
  })
  .extend({
    anchors: z.array(z.string()),
    imageQueriesUsed: z.array(z.string()),
    referenceFacts: z.array(z.string()),
    glossary: z.array(
      z.object({
        term: z.string(),
        definition: z.string(),
      }),
    ),
    questionBank: z.array(
      z.object({
        question: requiredString,
        purpose: requiredString,
      }).strict(),
    ),
  })
  .strict();

export const choiceSceneDraftSchema = choiceSceneInput
  .pick({
    title: true,
    description: true,
    content: true,
  })
  .strict();

export const classifySceneDraftSchema = classifySceneInput
  .pick({
    title: true,
    description: true,
    content: true,
  })
  .strict();

export const interactionSceneDraftSchema = z
  .object({
    title: requiredString,
    description: requiredString,
    content: InteractionSceneContentSchema,
  })
  .strict();

const rawSessionPlanSchema = z
  .object({
    name: requiredString,
    description: requiredString,
    goal: requiredString,
  })
  .strict();

const rawTaskRetrievalPlanSchema = z
  .object({
    pdfQueries: requiredStringArray,
    imageQueries: requiredStringArray,
  })
  .strict();

const rawTaskDescriptionPlanSchema = z
  .object({
    rolePurpose: requiredString,
    dayInLifeMoments: requiredStringArray,
    walkthroughSteps: requiredStringArray,
    exampleScenarioSeed: requiredString,
    focusPoints: requiredStringArray,
    vocabulary: requiredStringArray,
    referenceFacts: requiredStringArray,
    questionThemes: requiredStringArray,
  })
  .strict();

const rawTaskChoicePlanSchema = z
  .object({
    decisionFocus: requiredString,
    stageGoals: requiredStringArray,
  })
  .strict();

const rawTaskClassifyPlanSchema = z
  .object({
    binThemes: requiredStringArray,
    artifactFocus: requiredString,
  })
  .strict();

const rawTaskInteractionPlanSchema = z
  .object({
    personaRole: requiredString,
    scenario: requiredString,
    objectives: requiredStringArray,
  })
  .strict();

const rawPlannedTaskSchema = z
  .object({
    reference: requiredString,
    name: requiredString,
    description: requiredString,
    goal: requiredString,
    retrieval: rawTaskRetrievalPlanSchema,
    descriptionPlan: rawTaskDescriptionPlanSchema,
    choicePlan: rawTaskChoicePlanSchema,
    classifyPlan: rawTaskClassifyPlanSchema,
    interactionPlan: rawTaskInteractionPlanSchema,
  })
  .strict();

export function createRawWorkSimulationPlanSchema(_taskCount: number) {
  return z
    .object({
      session: rawSessionPlanSchema,
      tasks: z.array(rawPlannedTaskSchema),
      completionSummary: requiredString,
    })
    .strict();
}

const rawChoiceSceneOptionSchema = z
  .object({
    id: requiredString,
    label: requiredString,
    image: requiredString,
  })
  .strict();

const rawChoiceSceneStageSchema = z
  .object({
    id: requiredString,
    question: requiredString,
    options: z.array(rawChoiceSceneOptionSchema),
    allowUnsure: z.boolean(),
    mode: z.enum(["single", "multi"]),
    correctOptionIds: requiredStringArray,
    initialSelectedOptionIds: requiredStringArray,
  })
  .strict();

const rawChoiceSceneContentSchema = z
  .object({
    helpTip: requiredString,
    stages: z.array(rawChoiceSceneStageSchema),
  })
  .strict();

const rawClassifySceneBinSchema = z
  .object({
    id: requiredString,
    name: requiredString,
    description: requiredString,
    color: requiredString,
    bgColor: requiredString,
    borderColor: requiredString,
  })
  .strict();

const rawClassifySceneItemSchema = z
  .object({
    id: requiredString,
    name: requiredString,
    image: requiredString,
    imageQuery: requiredString,
    binId: requiredString,
  })
  .strict();

const rawClassifySceneContentSchema = z
  .object({
    helpTip: requiredString,
    labels: z
      .object({
        itemsHeading: requiredString,
        submitTitle: requiredString,
        emptyStateMessage: requiredString,
      })
      .strict(),
    bins: z.array(rawClassifySceneBinSchema),
    items: z.array(rawClassifySceneItemSchema),
    autoPopulateImages: z.boolean(),
  })
  .strict();

export const rawDescriptionSceneDraftSchema = z
  .object({
    title: requiredString,
    description: requiredString,
    markdown: requiredString,
    anchors: requiredStringArray,
    imageQueriesUsed: requiredStringArray,
    referenceFacts: requiredStringArray,
    glossary: z.array(
      z
        .object({
          term: requiredString,
          definition: requiredString,
        })
        .strict(),
    ),
    questionBank: z.array(
      z
        .object({
          question: requiredString,
          purpose: requiredString,
        })
        .strict(),
    ),
  })
  .strict();

export const rawChoiceSceneDraftSchema = z
  .object({
    title: requiredString,
    description: requiredString,
    content: rawChoiceSceneContentSchema,
  })
  .strict();

export const rawClassifySceneDraftSchema = z
  .object({
    title: requiredString,
    description: requiredString,
    content: rawClassifySceneContentSchema,
  })
  .strict();

export const rawInteractionSceneDraftSchema = z
  .object({
    title: requiredString,
    description: requiredString,
    content: interactionContentInputSchema,
  })
  .strict();

export type WorkSimulationPlan = z.infer<typeof workSimulationPlanSchema>;
export type PlannedTask = z.infer<typeof plannedTaskSchema>;
export type DescriptionSceneDraft = z.infer<typeof descriptionSceneDraftSchema>;
export type ChoiceSceneDraft = z.infer<typeof choiceSceneDraftSchema>;
export type ClassifySceneDraft = z.infer<typeof classifySceneDraftSchema>;
export type InteractionSceneDraft = z.infer<typeof interactionSceneDraftSchema>;
export type RawWorkSimulationPlan = z.infer<
  ReturnType<typeof createRawWorkSimulationPlanSchema>
>;
export type RawPlannedTask = z.infer<typeof rawPlannedTaskSchema>;
export type RawDescriptionSceneDraft = z.infer<
  typeof rawDescriptionSceneDraftSchema
>;
export type RawChoiceSceneDraft = z.infer<typeof rawChoiceSceneDraftSchema>;
export type RawClassifySceneDraft = z.infer<typeof rawClassifySceneDraftSchema>;
export type RawInteractionSceneDraft = z.infer<
  typeof rawInteractionSceneDraftSchema
>;
