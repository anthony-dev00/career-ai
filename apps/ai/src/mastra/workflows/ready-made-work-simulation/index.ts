import { z } from "zod";
import { init } from "@mastra/inngest";
import { prisma } from "@thorneai/db";
import {
  ReadyMadeTaskBlueprintSchema,
  ReadyMadeWorkSimulationBlueprintSchema,
} from "@thorneai/types/simulations";

import { inngest } from "../../inngest";
import { workSimulationLogger } from "../../logger";
import {
  assembleReadyMadeWorkSimulationBlueprint,
  generateReadyMadeWorkSimulationPlan,
} from "../../lib/work-simulation/generation/blueprint-generator";
import {
  upsertReadyMadeWorkSimulationTemplate,
} from "../../lib/work-simulation/persistence/ready-made";
import { searchImages } from "../../lib/work-simulation/search/search-images";
import {
  readyMadeTaskWorkflowInputSchema,
  readyMadeTaskWorkflowResultsSchema,
  readyMadeWorkSimulationAssembledSchema,
  readyMadeWorkSimulationGeneratorWorkflowInputSchema,
  readyMadeWorkSimulationGeneratorWorkflowOutputSchema,
  readyMadeWorkSimulationPlannedSchema,
  readyMadeWorkSimulationResolvedInputSchema,
} from "./schemas";
import {
  READY_MADE_TASK_WORKFLOW_CONCURRENCY,
  readyMadeTaskWorkflow,
} from "./task-workflow";

const { createStep, createWorkflow } = init(inngest);

export const READY_MADE_WORK_SIMULATION_GENERATOR_WORKFLOW_ID =
  "ready-made-work-simulation-generator-workflow";
const workflowLogger = workSimulationLogger.child({
  workflow: READY_MADE_WORK_SIMULATION_GENERATOR_WORKFLOW_ID,
});

type ReadyMadeProgressEvent = {
  type: "admin_ready_made_progress";
  cluster: string;
  role: string;
  phase:
    | "workflow_started"
    | "planning_started"
    | "workflow_completed"
    | "workflow_failed";
  templateId?: string | null;
  totalTasks?: number;
  message?: string | null;
  error?: string | null;
  timestamp: string;
};

async function emitReadyMadeProgress(
  writer:
    | {
        write: (event: ReadyMadeProgressEvent) => Promise<void>;
      }
    | undefined,
  event: Omit<ReadyMadeProgressEvent, "type" | "timestamp">,
) {
  if (!writer) return;
  try {
    await writer.write({
      type: "admin_ready_made_progress",
      timestamp: new Date().toISOString(),
      ...event,
    });
  } catch (error) {
    workSimulationLogger.warn("[ready-made-work-simulation] failed to emit progress event", { error });
  }
}

function toErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "Workflow failed.";
}

const READY_MADE_NAME_MAX_LENGTH = 60;
const READY_MADE_DESCRIPTION_MAX_LENGTH = 180;

function normalizeOverviewText(
  value: string | null | undefined,
  maxLength: number,
) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized.length) {
    return null;
  }

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return normalized.slice(0, maxLength).trimEnd();
}

function resolveReadyMadeOverview(params: {
  cluster: string;
  role: string;
  session: {
    name: string | null;
    description: string | null;
    goal: string | null;
  };
}) {
  const name =
    normalizeOverviewText(params.session.name, READY_MADE_NAME_MAX_LENGTH) ??
    normalizeOverviewText(
      `${params.role} Work Simulation`,
      READY_MADE_NAME_MAX_LENGTH,
    ) ??
    "Work Simulation";

  const description =
    normalizeOverviewText(
      params.session.description,
      READY_MADE_DESCRIPTION_MAX_LENGTH,
    ) ??
    normalizeOverviewText(params.session.goal, READY_MADE_DESCRIPTION_MAX_LENGTH) ??
    normalizeOverviewText(
      `Practice realistic ${params.role} tasks in ${params.cluster}.`,
      READY_MADE_DESCRIPTION_MAX_LENGTH,
    ) ??
    "Practice a realistic work simulation scenario.";

  return { name, description };
}

async function resolveReadyMadeCoverImage(params: {
  cluster: string;
  role: string;
  name: string;
  description: string;
  goal: string | null;
}) {
  const queryCandidates = [
    params.name,
    params.description,
    params.goal,
    `${params.role} workplace`,
    `${params.cluster} ${params.role}`,
  ]
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter((value) => value.length > 0);

  for (const query of queryCandidates) {
    const result = await searchImages(query, 1);
    const image = result.images[0];
    if (image?.url) {
      return image.url;
    }
  }

  return null;
}

const resolveVariantStep = createStep({
  id: "resolve-ready-made-work-simulation-variant",
  inputSchema: readyMadeWorkSimulationGeneratorWorkflowInputSchema,
  outputSchema: readyMadeWorkSimulationResolvedInputSchema,
  execute: async ({ inputData, writer }) => {
    const startedAt = Date.now();
    workflowLogger.info("Starting ready-made simulation generation.", {
      cluster: inputData.cluster,
      role: inputData.role,
      taskCount: inputData.taskCount,
    });

    await emitReadyMadeProgress(writer, {
      cluster: inputData.cluster,
      role: inputData.role,
      phase: "workflow_started",
      totalTasks: inputData.taskCount,
      message: "Workflow started.",
    });

    try {
      const latestVariant = await prisma.readyMadeWorkSimulation.findFirst({
        where: {
          cluster: inputData.cluster,
          role: inputData.role,
        },
        select: {
          variantIndex: true,
        },
        orderBy: {
          variantIndex: "desc",
        },
      });
      const nextVariantIndex = (latestVariant?.variantIndex ?? 0) + 1;

      workflowLogger.info("Resolved next ready-made variant index.", {
        cluster: inputData.cluster,
        role: inputData.role,
        nextVariantIndex,
        elapsedMs: Date.now() - startedAt,
      });

      return {
        cluster: inputData.cluster,
        role: inputData.role,
        taskCount: inputData.taskCount,
        nextVariantIndex,
      };
    } catch (error) {
      await emitReadyMadeProgress(writer, {
        cluster: inputData.cluster,
        role: inputData.role,
        phase: "workflow_failed",
        totalTasks: inputData.taskCount,
        error: toErrorMessage(error),
        message: "Failed to resolve template variant.",
      });
      throw error;
    }
  },
});

const planStep = createStep({
  id: "plan-ready-made-work-simulation",
  inputSchema: readyMadeWorkSimulationResolvedInputSchema,
  outputSchema: readyMadeWorkSimulationPlannedSchema,
  execute: async ({ inputData, writer }) => {
    const startedAt = Date.now();

    await emitReadyMadeProgress(writer, {
      cluster: inputData.cluster,
      role: inputData.role,
      phase: "planning_started",
      totalTasks: inputData.taskCount,
      message: "Planning workflow content.",
    });

    try {
      const { plan, pdfContext } = await generateReadyMadeWorkSimulationPlan({
        cluster: inputData.cluster,
        role: inputData.role,
        taskCount: inputData.taskCount,
      });

      workflowLogger.info("Ready-made plan generated.", {
        cluster: inputData.cluster,
        role: inputData.role,
        plannedTasks: plan.tasks.length,
        elapsedMs: Date.now() - startedAt,
      });

      return {
        cluster: inputData.cluster,
        role: inputData.role,
        taskCount: inputData.taskCount,
        nextVariantIndex: inputData.nextVariantIndex,
        plan,
        pdfContext,
      };
    } catch (error) {
      await emitReadyMadeProgress(writer, {
        cluster: inputData.cluster,
        role: inputData.role,
        phase: "workflow_failed",
        totalTasks: inputData.taskCount,
        error: toErrorMessage(error),
        message: "Failed during planning.",
      });
      throw error;
    }
  },
});

const prepareTaskInputsStep = createStep({
  id: "prepare-ready-made-task-workflow-inputs",
  inputSchema: readyMadeWorkSimulationPlannedSchema,
  outputSchema: z.array(readyMadeTaskWorkflowInputSchema),
  execute: async ({ inputData, writer }) => {
    const startedAt = Date.now();
    try {
      const taskInputs = inputData.plan.tasks.map((task, index) => ({
        cluster: inputData.cluster,
        role: inputData.role,
        session: inputData.plan.session,
        task,
        pdfContext: inputData.pdfContext,
        slot: index + 1,
      }));

      workflowLogger.info("Ready-made task workflow inputs prepared.", {
        cluster: inputData.cluster,
        role: inputData.role,
        tasks: taskInputs.length,
        concurrency: READY_MADE_TASK_WORKFLOW_CONCURRENCY,
        elapsedMs: Date.now() - startedAt,
      });

      return taskInputs;
    } catch (error) {
      await emitReadyMadeProgress(writer, {
        cluster: inputData.cluster,
        role: inputData.role,
        phase: "workflow_failed",
        totalTasks: inputData.taskCount,
        error: toErrorMessage(error),
        message: "Failed while preparing task inputs.",
      });
      throw error;
    }
  },
});

const assembleBlueprintStep = createStep({
  id: "assemble-ready-made-work-simulation-blueprint",
  inputSchema: readyMadeTaskWorkflowResultsSchema,
  outputSchema: readyMadeWorkSimulationAssembledSchema,
  execute: async ({ inputData, getStepResult, writer }) => {
    const planned = readyMadeWorkSimulationPlannedSchema.parse(
      getStepResult("plan-ready-made-work-simulation"),
    );

    const startedAt = Date.now();
    try {
      const blueprint = assembleReadyMadeWorkSimulationBlueprint({
        cluster: planned.cluster,
        role: planned.role,
        session: planned.plan.session,
        tasks: inputData.map((entry) => ({
          slot: entry.slot,
          taskBlueprint: ReadyMadeTaskBlueprintSchema.parse(entry.taskBlueprint),
        })),
      });

      workflowLogger.info("Ready-made blueprint assembled.", {
        cluster: planned.cluster,
        role: planned.role,
        tasks: blueprint.tasks.length,
        elapsedMs: Date.now() - startedAt,
      });

      return {
        cluster: planned.cluster,
        role: planned.role,
        taskCount: planned.taskCount,
        nextVariantIndex: planned.nextVariantIndex,
        blueprint,
      };
    } catch (error) {
      await emitReadyMadeProgress(writer, {
        cluster: planned.cluster,
        role: planned.role,
        phase: "workflow_failed",
        totalTasks: planned.taskCount,
        error: toErrorMessage(error),
        message: "Failed while assembling blueprint.",
      });
      throw error;
    }
  },
});

const persistReadyMadeStep = createStep({
  id: "persist-ready-made-work-simulation-template",
  inputSchema: readyMadeWorkSimulationAssembledSchema,
  outputSchema: readyMadeWorkSimulationGeneratorWorkflowOutputSchema,
  execute: async ({ inputData, writer }) => {
    const startedAt = Date.now();
    try {
      const blueprint = ReadyMadeWorkSimulationBlueprintSchema.parse(
        inputData.blueprint,
      );
      const overview = resolveReadyMadeOverview({
        cluster: inputData.cluster,
        role: inputData.role,
        session: blueprint.session,
      });
      const coverImageUrl = await resolveReadyMadeCoverImage({
        cluster: inputData.cluster,
        role: inputData.role,
        name: overview.name,
        description: overview.description,
        goal: blueprint.session.goal ?? null,
      });

      const upserted = await upsertReadyMadeWorkSimulationTemplate({
        hasImage: Boolean(coverImageUrl),
        imageUrl: coverImageUrl,
        cluster: inputData.cluster,
        role: inputData.role,
        variantIndex: inputData.nextVariantIndex,
        name: overview.name,
        description: overview.description,
        goal: blueprint.session.goal ?? null,
        sourceModel: process.env.OPENAI_MODEL ?? "gpt-5",
        blueprint,
        generatedAt: new Date(),
        overwrite: true,
      });

      workflowLogger.info("Ready-made template persisted.", {
        templateId: upserted.record.id,
        variantIndex: upserted.record.variantIndex,
        version: upserted.record.version,
        hasImage: Boolean(coverImageUrl),
        status: upserted.status,
        cluster: inputData.cluster,
        role: inputData.role,
        elapsedMs: Date.now() - startedAt,
      });

      await emitReadyMadeProgress(writer, {
        cluster: inputData.cluster,
        role: inputData.role,
        phase: "workflow_completed",
        templateId: upserted.record.id,
        message:
          upserted.status === "updated"
            ? "Ready-made template updated."
            : "Ready-made template created.",
      });

      return {
        status: "completed" as const,
        templateId: upserted.record.id,
        variantIndex: upserted.record.variantIndex,
        version: upserted.record.version,
        sourceSessionId: null,
        message:
          upserted.status === "updated"
            ? "Ready-made template updated."
            : "Ready-made template created.",
      };
    } catch (error) {
      await emitReadyMadeProgress(writer, {
        cluster: inputData.cluster,
        role: inputData.role,
        phase: "workflow_failed",
        totalTasks: inputData.taskCount,
        error: toErrorMessage(error),
        message: "Failed while persisting template.",
      });
      throw error;
    }
  },
});

export const readyMadeWorkSimulationGeneratorWorkflow = createWorkflow({
  id: READY_MADE_WORK_SIMULATION_GENERATOR_WORKFLOW_ID,
  inputSchema: readyMadeWorkSimulationGeneratorWorkflowInputSchema,
  outputSchema: readyMadeWorkSimulationGeneratorWorkflowOutputSchema,
})
  .then(resolveVariantStep)
  .then(planStep)
  .then(prepareTaskInputsStep)
  .foreach(readyMadeTaskWorkflow, {
    concurrency: READY_MADE_TASK_WORKFLOW_CONCURRENCY,
  })
  .then(assembleBlueprintStep)
  .then(persistReadyMadeStep)
  .commit();
