import { z } from "zod";

const MAX_WORK_SIMULATION_TASKS = 4;
const DEFAULT_WORK_SIMULATION_TASK_COUNT = 3;

export const WORK_SIMULATION_GENERATOR_WORKFLOW_ID =
  "work-simulation-generator-workflow";
export const READY_MADE_WORK_SIMULATION_GENERATOR_WORKFLOW_ID =
  "ready-made-work-simulation-generator-workflow";

export const WorkSimulationTaskCountSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_WORK_SIMULATION_TASKS);

export const WorkSimulationGenerationTargetSchema = z.enum([
  "SESSION",
  "READY_MADE_TEMPLATE",
]);

export const WorkSimulationOwnershipScopeSchema = z.enum(["GLOBAL", "TENANT"]);

export const WorkSimulationVisibilityScopeSchema = z.enum([
  "GLOBAL",
  "TENANT",
  "INDIVIDUAL",
]);

// Base object schema (without superRefine) so we can use .extend() in Zod 3.x
const WorkSimulationGenerationTriggerObjectSchema = z.object({
  target: WorkSimulationGenerationTargetSchema.optional().default("SESSION"),
  sessionId: z.string().min(1).optional(),
  cluster: z.string().nullable(),
  role: z.string().nullable(),
  variantIndex: z.number().int().min(1).optional(),
  taskCount: WorkSimulationTaskCountSchema.optional().default(
    DEFAULT_WORK_SIMULATION_TASK_COUNT,
  ),
  overwrite: z.boolean().optional().default(false),
  notifyCompletionEmail: z.boolean().optional().default(true),
  isGenerated: z.boolean().optional().default(true),
  skipBilling: z.boolean().optional().default(false),
  ownershipScope:
    WorkSimulationOwnershipScopeSchema.optional().default("TENANT"),
  visibilityScope:
    WorkSimulationVisibilityScopeSchema.optional().default("GLOBAL"),
});

export const WorkSimulationGenerationTriggerSchema =
  WorkSimulationGenerationTriggerObjectSchema.superRefine((value, ctx) => {
    if (value.target === "SESSION" && !value.sessionId) {
      ctx.addIssue({
        path: ["sessionId"],
        code: z.ZodIssueCode.custom,
        message: "sessionId is required when target=SESSION.",
      });
    }

    if (value.target === "READY_MADE_TEMPLATE") {
      if (!value.cluster?.trim().length) {
        ctx.addIssue({
          path: ["cluster"],
          code: z.ZodIssueCode.custom,
          message: "cluster is required when target=READY_MADE_TEMPLATE.",
        });
      }

      if (!value.role?.trim().length) {
        ctx.addIssue({
          path: ["role"],
          code: z.ZodIssueCode.custom,
          message: "role is required when target=READY_MADE_TEMPLATE.",
        });
      }
    }
  });

// Base object for start schema (extends trigger base without refinements)
const WorkSimulationGenerationStartObjectSchema =
  WorkSimulationGenerationTriggerObjectSchema.extend({
    userId: z.string().min(1).optional(),
    organizationId: z.string().min(1).optional(),
  });

export const WorkSimulationGenerationStartSchema =
  WorkSimulationGenerationStartObjectSchema.superRefine((value, ctx) => {
    if (value.target === "SESSION" && !value.userId) {
      ctx.addIssue({
        path: ["userId"],
        code: z.ZodIssueCode.custom,
        message: "userId is required when target=SESSION.",
      });
    }

    if (value.visibilityScope === "INDIVIDUAL" && !value.userId) {
      ctx.addIssue({
        path: ["userId"],
        code: z.ZodIssueCode.custom,
        message: "userId is required when visibilityScope=INDIVIDUAL.",
      });
    }

    if (value.visibilityScope === "TENANT" && !value.organizationId) {
      ctx.addIssue({
        path: ["organizationId"],
        code: z.ZodIssueCode.custom,
        message: "organizationId is required when visibilityScope=TENANT.",
      });
    }
  });

export const WorkSimulationGenerationRunSchema = z.object({
  workflowId: z.string().min(1),
  runId: z.string().min(1),
  target: WorkSimulationGenerationTargetSchema,
  sessionId: z.string().min(1).nullable(),
  cluster: z.string().nullable(),
  role: z.string().nullable(),
  variantIndex: z.number().int().min(1).nullable(),
  userId: z.string().min(1).nullable(),
  organizationId: z.string().min(1).nullable(),
  ownershipScope: WorkSimulationOwnershipScopeSchema,
  visibilityScope: WorkSimulationVisibilityScopeSchema,
});

export const WorkSimulationGenerationRunResponseSchema = z.object({
  triggered: z.boolean(),
  run: WorkSimulationGenerationRunSchema.nullable(),
});

// Backward-compatible aliases for existing imports during migration.
export const WorkSimulationWorkflowTriggerSchema =
  WorkSimulationGenerationTriggerObjectSchema.extend({
    target: z.literal("SESSION").optional().default("SESSION"),
  });

export const WorkSimulationWorkflowStartSchema =
  WorkSimulationGenerationStartObjectSchema.extend({
    target: z.literal("SESSION").optional().default("SESSION"),
  });

export const WorkSimulationWorkflowRunSchema =
  WorkSimulationGenerationRunSchema.extend({
    target: z.literal("SESSION"),
  });

export const WorkSimulationWorkflowRunResponseSchema =
  WorkSimulationGenerationRunResponseSchema;

export const ReadyMadeWorkSimulationWorkflowTriggerSchema =
  WorkSimulationGenerationTriggerObjectSchema.extend({
    target: z
      .literal("READY_MADE_TEMPLATE")
      .optional()
      .default("READY_MADE_TEMPLATE"),
    cluster: z.string().min(1),
    role: z.string().min(1),
    ownershipScope:
      WorkSimulationOwnershipScopeSchema.optional().default("GLOBAL"),
    visibilityScope:
      WorkSimulationVisibilityScopeSchema.optional().default("GLOBAL"),
    notifyCompletionEmail: z.boolean().optional().default(false),
    isGenerated: z.boolean().optional().default(false),
  });

export const ReadyMadeWorkSimulationWorkflowStartSchema =
  WorkSimulationGenerationStartObjectSchema.extend({
    target: z
      .literal("READY_MADE_TEMPLATE")
      .optional()
      .default("READY_MADE_TEMPLATE"),
    cluster: z.string().min(1),
    role: z.string().min(1),
    ownershipScope:
      WorkSimulationOwnershipScopeSchema.optional().default("GLOBAL"),
    visibilityScope:
      WorkSimulationVisibilityScopeSchema.optional().default("GLOBAL"),
    notifyCompletionEmail: z.boolean().optional().default(false),
    isGenerated: z.boolean().optional().default(false),
  });

export const ReadyMadeWorkSimulationWorkflowRunSchema =
  WorkSimulationGenerationRunSchema.extend({
    target: z.literal("READY_MADE_TEMPLATE"),
  });

export const ReadyMadeWorkSimulationWorkflowRunResponseSchema =
  WorkSimulationGenerationRunResponseSchema;

export type WorkSimulationGenerationTrigger = z.input<
  typeof WorkSimulationGenerationTriggerSchema
>;
export type WorkSimulationGenerationStart = z.input<
  typeof WorkSimulationGenerationStartSchema
>;
export type WorkSimulationGenerationRun = z.infer<
  typeof WorkSimulationGenerationRunSchema
>;
export type WorkSimulationGenerationRunResponse = z.infer<
  typeof WorkSimulationGenerationRunResponseSchema
>;

export type WorkSimulationWorkflowTrigger = z.input<
  typeof WorkSimulationWorkflowTriggerSchema
>;
export type WorkSimulationWorkflowStart = z.input<
  typeof WorkSimulationWorkflowStartSchema
>;
export type WorkSimulationWorkflowRun = z.infer<
  typeof WorkSimulationWorkflowRunSchema
>;
export type WorkSimulationWorkflowRunResponse = z.infer<
  typeof WorkSimulationWorkflowRunResponseSchema
>;
export type ReadyMadeWorkSimulationWorkflowTrigger = z.input<
  typeof ReadyMadeWorkSimulationWorkflowTriggerSchema
>;
export type ReadyMadeWorkSimulationWorkflowStart = z.input<
  typeof ReadyMadeWorkSimulationWorkflowStartSchema
>;
export type ReadyMadeWorkSimulationWorkflowRun = z.infer<
  typeof ReadyMadeWorkSimulationWorkflowRunSchema
>;
export type ReadyMadeWorkSimulationWorkflowRunResponse = z.infer<
  typeof ReadyMadeWorkSimulationWorkflowRunResponseSchema
>;
