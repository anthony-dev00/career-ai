import { z } from "zod";

import {
  descriptionSceneDraftSchema,
  plannedTaskSchema,
  workSimulationPlanSchema,
} from "../../lib/work-simulation/generation/agent-schemas";
import { PdfContextMatchSchema } from "../../lib/work-simulation/search/search-pdf-context";
import { WORK_SIMULATION_CATALOG as catalog } from "@thorneai/types/simulations";

const clusterOptions = Object.keys(catalog).sort();
const roleOptions = Array.from(
  new Set(
    Object.values(catalog).flatMap((cluster) =>
      cluster.job_roles.map((role) => role.name),
    ),
  ),
).sort();

if (clusterOptions.length === 0) {
  throw new Error(
    "Work simulation catalog is empty; cannot build cluster dropdown.",
  );
}

if (roleOptions.length === 0) {
  throw new Error(
    "Work simulation catalog has no roles; cannot build role dropdown.",
  );
}

const ClusterEnum = z.enum(clusterOptions as [string, ...string[]]);
const RoleEnum = z.enum(roleOptions as [string, ...string[]]);
const TaskCountSchema = z.coerce.number().int().min(1).max(4).default(3);

const rolesByCluster = new Map<string, Set<string>>(
  Object.entries(catalog).map(([cluster, data]) => [
    cluster,
    new Set(data.job_roles.map((role) => role.name)),
  ]),
);

type ClusterRoleInput = {
  cluster: string;
  role: string;
};

function validateRoleForCluster(
  input: ClusterRoleInput,
  ctx: z.RefinementCtx,
) {
  const validRoles = rolesByCluster.get(input.cluster);
  if (validRoles?.has(input.role)) return;

  ctx.addIssue({
    code: z.ZodIssueCode.custom,
    path: ["role"],
    message: `Role "${input.role}" is not valid for cluster "${input.cluster}".`,
  });
}

const readyMadeClusterRoleBaseSchema = z.object({
  cluster: ClusterEnum,
  role: RoleEnum,
});

const readyMadeWorkSimulationGeneratorWorkflowInputBaseSchema =
  readyMadeClusterRoleBaseSchema.extend({
    taskCount: TaskCountSchema,
  });

const clusterRoleVariants = Object.entries(catalog).map(([cluster, data]) => {
  const roles = data.job_roles.map((role) => role.name);
  if (roles.length === 0) {
    throw new Error(
      `Work simulation catalog cluster "${cluster}" has no roles.`,
    );
  }
  const roleSchema =
    roles.length === 1
      ? z.literal(roles[0])
      : z.enum(roles as [string, ...string[]]);
  return z.object({
    cluster: z.literal(cluster),
    role: roleSchema,
    taskCount: TaskCountSchema,
  });
});

const dynamicClusterRoleInputSchema =
  clusterRoleVariants.length > 1
    ? z.discriminatedUnion(
        "cluster",
        clusterRoleVariants as [
          (typeof clusterRoleVariants)[number],
          (typeof clusterRoleVariants)[number],
          ...(typeof clusterRoleVariants)[number][],
        ],
      )
    : clusterRoleVariants[0];

export const readyMadeWorkSimulationGeneratorWorkflowInputSchema =
  dynamicClusterRoleInputSchema.superRefine(validateRoleForCluster);

export const readyMadeWorkSimulationGeneratorWorkflowOutputSchema = z.object({
  status: z.enum(["completed", "skipped"]),
  templateId: z.string().nullable(),
  variantIndex: z.number().int().min(1).nullable(),
  version: z.number().int().nullable(),
  sourceSessionId: z.string().nullable(),
  message: z.string(),
});

const readyMadeWorkSimulationResolvedInputBaseSchema =
  readyMadeWorkSimulationGeneratorWorkflowInputBaseSchema.extend({
    nextVariantIndex: z.number().int().min(1),
  });

export const readyMadeWorkSimulationResolvedInputSchema =
  readyMadeWorkSimulationResolvedInputBaseSchema.superRefine(
    validateRoleForCluster,
  );

const readyMadeWorkSimulationPlannedBaseSchema =
  readyMadeWorkSimulationResolvedInputBaseSchema.extend({
    plan: workSimulationPlanSchema,
    pdfContext: z.array(PdfContextMatchSchema),
  });

export const readyMadeWorkSimulationPlannedSchema =
  readyMadeWorkSimulationPlannedBaseSchema.superRefine(validateRoleForCluster);

const readyMadeTaskWorkflowInputBaseSchema = z.object({
  cluster: ClusterEnum,
  role: RoleEnum,
  session: workSimulationPlanSchema.shape.session,
  task: plannedTaskSchema,
  pdfContext: z.array(PdfContextMatchSchema),
  slot: z.number().int().min(1),
});

export const readyMadeTaskWorkflowInputSchema =
  readyMadeTaskWorkflowInputBaseSchema.superRefine(validateRoleForCluster);

const readyMadeTaskDescriptionExecutionBaseSchema =
  readyMadeTaskWorkflowInputBaseSchema.extend({
    descriptionDraft: descriptionSceneDraftSchema,
  });

export const readyMadeTaskDescriptionExecutionSchema =
  readyMadeTaskDescriptionExecutionBaseSchema.superRefine(
    validateRoleForCluster,
  );

export const readyMadeTaskWorkflowResultSchema = z.object({
  slot: z.number().int().min(1),
  taskReference: z.string().min(1),
  taskBlueprint: z.unknown(),
});

export const readyMadeTaskWorkflowResultsSchema = z
  .array(readyMadeTaskWorkflowResultSchema)
  .min(1);

const readyMadeWorkSimulationAssembledBaseSchema =
  readyMadeWorkSimulationResolvedInputBaseSchema.extend({
    blueprint: z.unknown(),
  });

export const readyMadeWorkSimulationAssembledSchema =
  readyMadeWorkSimulationAssembledBaseSchema.superRefine(
    validateRoleForCluster,
  );
