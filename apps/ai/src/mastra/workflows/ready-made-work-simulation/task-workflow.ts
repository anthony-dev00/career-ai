import { z } from "zod";
import { init } from "@mastra/inngest";

import { inngest } from "../../inngest";
import { workSimulationLogger } from "../../logger";
import {
  choiceSceneDraftSchema,
  classifySceneDraftSchema,
  interactionSceneDraftSchema,
} from "../../lib/work-simulation/generation/agent-schemas";
import {
  buildReadyMadeTaskBlueprint,
  generateReadyMadeChoiceDraft,
  generateReadyMadeClassifyDraft,
  generateReadyMadeDescriptionDraft,
  generateReadyMadeInteractionDraft,
} from "../../lib/work-simulation/generation/blueprint-generator";
import {
  readyMadeTaskDescriptionExecutionSchema,
  readyMadeTaskWorkflowInputSchema,
  readyMadeTaskWorkflowResultSchema,
} from "./schemas";

const { createStep, createWorkflow } = init(inngest);

export const READY_MADE_TASK_WORKFLOW_ID = "ready-made-work-simulation-task";
export const READY_MADE_TASK_WORKFLOW_CONCURRENCY = (() => {
  const raw = Number(process.env.READY_MADE_TASK_WORKFLOW_CONCURRENCY ?? "3");
  if (Number.isFinite(raw) && raw >= 1) {
    return Math.floor(raw);
  }
  return 2;
})();

const workflowLogger = workSimulationLogger.child({
  workflow: READY_MADE_TASK_WORKFLOW_ID,
});

const DESCRIPTION_STEP_ID = "generate-ready-made-description-scene";
const CHOICE_STEP_ID = "generate-ready-made-choice-scene";
const CLASSIFY_STEP_ID = "generate-ready-made-classify-scene";
const INTERACTION_STEP_ID = "generate-ready-made-interaction-scene";
const AGGREGATE_STEP_ID = "aggregate-ready-made-task";

type ReadyMadeProgressEvent = {
  type: "admin_ready_made_progress";
  cluster: string;
  role: string;
  phase:
    | "task_started"
    | "task_completed"
    | "scene_generated"
    | "workflow_failed";
  taskSlot?: number;
  totalTasks?: number;
  sceneType?: "DESCRIPTION" | "CHOICE" | "CLASSIFY" | "INTERACTION";
  sceneTitle?: string | null;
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
    workSimulationLogger.warn("[ready-made-task-workflow] failed to emit progress event", { error });
  }
}

function toErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "Workflow failed.";
}

const descriptionStep = createStep({
  id: DESCRIPTION_STEP_ID,
  inputSchema: readyMadeTaskWorkflowInputSchema,
  outputSchema: readyMadeTaskDescriptionExecutionSchema,
  execute: async ({ inputData, writer }) => {
    const startedAt = Date.now();
    workflowLogger.info("Ready-made description step started.", {
      cluster: inputData.cluster,
      role: inputData.role,
      taskReference: inputData.task.reference,
      slot: inputData.slot,
    });

    await emitReadyMadeProgress(writer, {
      cluster: inputData.cluster,
      role: inputData.role,
      phase: "task_started",
      taskSlot: inputData.slot,
      message: `Task ${inputData.slot} started.`,
    });

    try {
      const descriptionDraft = await generateReadyMadeDescriptionDraft({
        cluster: inputData.cluster,
        role: inputData.role,
        session: inputData.session,
        task: inputData.task,
        pdfContext: inputData.pdfContext,
      });

      workflowLogger.info("Ready-made description step completed.", {
        cluster: inputData.cluster,
        role: inputData.role,
        taskReference: inputData.task.reference,
        slot: inputData.slot,
        elapsedMs: Date.now() - startedAt,
      });

      return {
        ...inputData,
        descriptionDraft,
      };
    } catch (error) {
      await emitReadyMadeProgress(writer, {
        cluster: inputData.cluster,
        role: inputData.role,
        phase: "workflow_failed",
        taskSlot: inputData.slot,
        error: toErrorMessage(error),
        message: `Task ${inputData.slot} failed during description generation.`,
      });
      throw error;
    }
  },
});

const choiceStep = createStep({
  id: CHOICE_STEP_ID,
  inputSchema: readyMadeTaskDescriptionExecutionSchema,
  outputSchema: choiceSceneDraftSchema,
  execute: async ({ inputData, writer }) => {
    const startedAt = Date.now();
    workflowLogger.debug("Ready-made choice step started.", {
      taskReference: inputData.task.reference,
      slot: inputData.slot,
    });

    try {
      const choice = await generateReadyMadeChoiceDraft({
        cluster: inputData.cluster,
        role: inputData.role,
        session: inputData.session,
        task: inputData.task,
        description: inputData.descriptionDraft,
      });

      workflowLogger.debug("Ready-made choice step completed.", {
        taskReference: inputData.task.reference,
        slot: inputData.slot,
        elapsedMs: Date.now() - startedAt,
      });

      return choiceSceneDraftSchema.parse(choice);
    } catch (error) {
      await emitReadyMadeProgress(writer, {
        cluster: inputData.cluster,
        role: inputData.role,
        phase: "workflow_failed",
        taskSlot: inputData.slot,
        error: toErrorMessage(error),
        message: `Task ${inputData.slot} failed during choice scene generation.`,
      });
      throw error;
    }
  },
});

const classifyStep = createStep({
  id: CLASSIFY_STEP_ID,
  inputSchema: readyMadeTaskDescriptionExecutionSchema,
  outputSchema: classifySceneDraftSchema,
  execute: async ({ inputData, writer }) => {
    const startedAt = Date.now();
    workflowLogger.debug("Ready-made classify step started.", {
      taskReference: inputData.task.reference,
      slot: inputData.slot,
    });

    try {
      const classify = await generateReadyMadeClassifyDraft({
        cluster: inputData.cluster,
        role: inputData.role,
        session: inputData.session,
        task: inputData.task,
        description: inputData.descriptionDraft,
      });

      workflowLogger.debug("Ready-made classify step completed.", {
        taskReference: inputData.task.reference,
        slot: inputData.slot,
        elapsedMs: Date.now() - startedAt,
      });

      return classifySceneDraftSchema.parse(classify);
    } catch (error) {
      await emitReadyMadeProgress(writer, {
        cluster: inputData.cluster,
        role: inputData.role,
        phase: "workflow_failed",
        taskSlot: inputData.slot,
        error: toErrorMessage(error),
        message: `Task ${inputData.slot} failed during classify scene generation.`,
      });
      throw error;
    }
  },
});

const interactionStep = createStep({
  id: INTERACTION_STEP_ID,
  inputSchema: readyMadeTaskDescriptionExecutionSchema,
  outputSchema: interactionSceneDraftSchema,
  execute: async ({ inputData, writer }) => {
    const startedAt = Date.now();
    workflowLogger.debug("Ready-made interaction step started.", {
      taskReference: inputData.task.reference,
      slot: inputData.slot,
    });

    try {
      const interaction = await generateReadyMadeInteractionDraft({
        cluster: inputData.cluster,
        role: inputData.role,
        session: inputData.session,
        task: inputData.task,
        description: inputData.descriptionDraft,
        pdfContext: inputData.pdfContext,
      });

      workflowLogger.debug("Ready-made interaction step completed.", {
        taskReference: inputData.task.reference,
        slot: inputData.slot,
        elapsedMs: Date.now() - startedAt,
      });

      return interactionSceneDraftSchema.parse(interaction);
    } catch (error) {
      await emitReadyMadeProgress(writer, {
        cluster: inputData.cluster,
        role: inputData.role,
        phase: "workflow_failed",
        taskSlot: inputData.slot,
        error: toErrorMessage(error),
        message: `Task ${inputData.slot} failed during interaction scene generation.`,
      });
      throw error;
    }
  },
});

const aggregateStep = createStep({
  id: AGGREGATE_STEP_ID,
  inputSchema: z.object({
    [CHOICE_STEP_ID]: choiceSceneDraftSchema,
    [CLASSIFY_STEP_ID]: classifySceneDraftSchema,
    [INTERACTION_STEP_ID]: interactionSceneDraftSchema,
  }),
  outputSchema: readyMadeTaskWorkflowResultSchema,
  execute: async ({ inputData, getStepResult, writer }) => {
    let descriptionResult: z.infer<
      typeof readyMadeTaskDescriptionExecutionSchema
    > | null = null;
    try {
      descriptionResult = readyMadeTaskDescriptionExecutionSchema.parse(
        getStepResult(DESCRIPTION_STEP_ID),
      );

      const result = {
        slot: descriptionResult.slot,
        taskReference: descriptionResult.task.reference,
        taskBlueprint: buildReadyMadeTaskBlueprint({
          description: descriptionResult.descriptionDraft,
          choice: inputData[CHOICE_STEP_ID],
          classify: inputData[CLASSIFY_STEP_ID],
          interaction: inputData[INTERACTION_STEP_ID],
          task: descriptionResult.task,
        }),
      };

      await emitReadyMadeProgress(writer, {
        cluster: descriptionResult.cluster,
        role: descriptionResult.role,
        phase: "task_completed",
        taskSlot: descriptionResult.slot,
        message: `Task ${descriptionResult.slot} completed.`,
      });

      if (
        result.taskBlueprint &&
        typeof result.taskBlueprint === "object" &&
        Array.isArray((result.taskBlueprint as { scenes?: unknown[] }).scenes)
      ) {
        for (const scene of (result.taskBlueprint as { scenes: unknown[] }).scenes) {
          if (!scene || typeof scene !== "object") continue;
          const sceneType = (scene as { type?: string }).type;
          const sceneTitle = (scene as { title?: string | null }).title ?? null;
          if (
            sceneType === "DESCRIPTION" ||
            sceneType === "CHOICE" ||
            sceneType === "CLASSIFY" ||
            sceneType === "INTERACTION"
          ) {
            await emitReadyMadeProgress(writer, {
              cluster: descriptionResult.cluster,
              role: descriptionResult.role,
              phase: "scene_generated",
              taskSlot: descriptionResult.slot,
              sceneType,
              sceneTitle,
              message: `${sceneType} scene generated for task ${descriptionResult.slot}.`,
            });
          }
        }
      }

      return result;
    } catch (error) {
      const cluster =
        typeof descriptionResult?.cluster === "string"
          ? descriptionResult.cluster
          : "unknown";
      const role =
        typeof descriptionResult?.role === "string"
          ? descriptionResult.role
          : "unknown";
      const taskSlot =
        typeof descriptionResult?.slot === "number" ? descriptionResult.slot : undefined;

      await emitReadyMadeProgress(writer, {
        cluster,
        role,
        phase: "workflow_failed",
        taskSlot,
        error: toErrorMessage(error),
        message:
          taskSlot != null
            ? `Task ${taskSlot} failed while assembling scenes.`
            : "Task failed while assembling scenes.",
      });
      throw error;
    }
  },
});

export const readyMadeTaskWorkflow = createWorkflow({
  id: READY_MADE_TASK_WORKFLOW_ID,
  inputSchema: readyMadeTaskWorkflowInputSchema,
  outputSchema: readyMadeTaskWorkflowResultSchema,
})
  .then(descriptionStep)
  .parallel([choiceStep, classifyStep, interactionStep])
  .then(aggregateStep)
  .commit();
