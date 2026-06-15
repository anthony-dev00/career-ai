import { z } from "zod";

import {
  DEFAULT_TASK_COUNT,
} from "../../lib/work-simulation/generation/constants";
import {
  choiceSceneDraftSchema,
  classifySceneDraftSchema,
  descriptionSceneDraftSchema,
  interactionSceneDraftSchema,
  plannedTaskSchema,
  workSimulationPlanSchema,
} from "../../lib/work-simulation/generation/agent-schemas";
import { PdfContextMatchSchema } from "../../lib/work-simulation/search/search-pdf-context";
import {
  workSimulationStreamEventSchema,
} from "../../lib/work-simulation/streaming";
import {
  SimulationGenerationStateSchema,
  SimulationSceneTypeEnum,
} from "../../lib/work-simulation/types/session";

export const workSimulationWorkflowInputSchema = z.object({
  sessionId: z.string(),
  userId: z.string(),
  organizationId: z.string().nullable().default(null),
  cluster: z.string().nullable().default(null),
  role: z.string().nullable().default(null),
  taskCount: z.coerce.number().int().default(DEFAULT_TASK_COUNT),
  isGenerated: z.boolean().default(true),
  skipBilling: z.boolean().default(false),
  notifyCompletionEmail: z.boolean().default(true),
  ownershipScope: z.enum(["GLOBAL", "TENANT"]).default("TENANT"),
  visibilityScope: z.enum(["GLOBAL", "TENANT", "INDIVIDUAL"]).default("INDIVIDUAL"),
});

export const workSimulationWorkflowResolvedInputSchema =
  workSimulationWorkflowInputSchema.extend({
    organizationId: z.string().nullable(),
    cluster: z.string().nullable(),
    role: z.string().nullable(),
    taskCount: z.number().int(),
    isGenerated: z.boolean(),
    skipBilling: z.boolean(),
    notifyCompletionEmail: z.boolean(),
    ownershipScope: z.enum(["GLOBAL", "TENANT"]),
    visibilityScope: z.enum(["GLOBAL", "TENANT", "INDIVIDUAL"]),
  });

export const workSimulationBootstrapSchema =
  workSimulationWorkflowResolvedInputSchema.extend({
    state: SimulationGenerationStateSchema,
    pdfContext: z.array(PdfContextMatchSchema),
  });

export const workSimulationPlannedSchema = workSimulationBootstrapSchema.extend({
  plan: workSimulationPlanSchema,
});

export const taskExecutionSchema = plannedTaskSchema.extend({
  slot: z.number().int(),
  taskId: z.string(),
});

export const workSimulationExecutionPlanSchema =
  workSimulationWorkflowResolvedInputSchema.extend({
    pdfContext: z.array(PdfContextMatchSchema),
    plan: workSimulationPlanSchema,
    taskExecutions: z.array(taskExecutionSchema),
  });

export const taskWorkflowInputSchema = workSimulationExecutionPlanSchema
  .omit({
    taskExecutions: true,
  })
  .extend({
    taskExecution: taskExecutionSchema,
  });

export const workSimulationTaskWorkflowInputsSchema = z
  .array(taskWorkflowInputSchema)
  ;

export const taskSceneStepResultSchema = z.object({
  sceneType: SimulationSceneTypeEnum,
  status: z.enum(["skipped", "existing", "created"]),
  sceneId: z.string().nullable(),
});

export const taskGeneratedSceneStatusSchema = z.object({
  sceneType: SimulationSceneTypeEnum,
  status: z.enum(["existing", "pending"]),
  sceneId: z.string().nullable(),
});

export const taskChoiceGenerationSchema = z.object({
  sceneStatus: taskGeneratedSceneStatusSchema.extend({
    sceneType: z.literal("CHOICE"),
  }),
  generationPrompt: z.string().nullable(),
  draft: choiceSceneDraftSchema.nullable(),
});

export const taskClassifyGenerationSchema = z.object({
  sceneStatus: taskGeneratedSceneStatusSchema.extend({
    sceneType: z.literal("CLASSIFY"),
  }),
  generationPrompt: z.string().nullable(),
  draft: classifySceneDraftSchema.nullable(),
});

export const taskInteractionGenerationSchema = z.object({
  sceneStatus: taskGeneratedSceneStatusSchema.extend({
    sceneType: z.literal("INTERACTION"),
  }),
  generationPrompt: z.string().nullable(),
  draft: interactionSceneDraftSchema.nullable(),
});

export const taskDescriptionExecutionSchema = taskWorkflowInputSchema.extend({
  generationPrompt: z.string().nullable(),
  descriptionDraft: descriptionSceneDraftSchema,
  descriptionSceneId: z.string(),
  sceneStatus: taskSceneStepResultSchema,
});

export const taskWorkflowResultSchema = z.object({
  slot: z.number().int(),
  taskId: z.string(),
  status: z.literal("completed"),
  sceneResults: z.array(taskSceneStepResultSchema),
});

export const workSimulationTaskResultsSchema = z
  .array(taskWorkflowResultSchema)
  ;

export const workSimulationWorkflowFinalStatusSchema = z.enum([
  "completed",
  "error",
]);

export const workSimulationWorkflowOutputSchema = z.object({
  sessionId: z.string(),
  userId: z.string(),
  taskCount: z.number().int().optional(),
  status: workSimulationWorkflowFinalStatusSchema,
  phase: SimulationGenerationStateSchema.shape.status.shape.phase,
  message: z.string().nullable(),
  error: z.string().nullable(),
  state: SimulationGenerationStateSchema,
});

export const workSimulationWorkflowStreamEventSchema =
  workSimulationStreamEventSchema;

export type WorkSimulationWorkflowStreamEvent = z.infer<
  typeof workSimulationStreamEventSchema
>;
