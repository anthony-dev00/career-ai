import { prisma } from "@thorneai/db";
import { init } from "@mastra/inngest";

import { inngest } from "../../inngest";
import { workSimulationLogger } from "../../logger";
import { loadSimulationState } from "../../lib/work-simulation/persistence/load-state";
import type { SimulationGenerationState } from "../../lib/work-simulation/types/session";
import {
  bootstrapWorkSimulation,
  finalizeWorkSimulation,
  persistWorkSimulationPlan,
  planWorkSimulation,
} from "./runner";
import {
  workSimulationBootstrapSchema,
  workSimulationPlannedSchema,
  workSimulationTaskWorkflowInputsSchema,
  workSimulationTaskResultsSchema,
  workSimulationWorkflowInputSchema,
  workSimulationWorkflowOutputSchema,
  workSimulationWorkflowResolvedInputSchema,
  workSimulationExecutionPlanSchema,
} from "./schemas";
import {
  workSimulationTaskWorkflow,
  WORK_SIMULATION_TASK_WORKFLOW_CONCURRENCY,
} from "./task-workflow";
import {
  writeWorkSimulationStateEvent,
  writeWorkSimulationStatusEvent,
} from "./streaming";
import {
  PLAN_WORK_SIMULATION_STEP_ID,
  WORK_SIMULATION_GENERATOR_WORKFLOW_ID,
} from "./constants";

export { WORK_SIMULATION_GENERATOR_WORKFLOW_ID } from "./constants";

const { createWorkflow, createStep } = init(inngest);
const workflowLogger = workSimulationLogger.child({
  workflow: WORK_SIMULATION_GENERATOR_WORKFLOW_ID,
});
function buildRunMeta(runId: string, retryCount: number) {
  return {
    runId,
    retryCount,
  };
}

const resolveInputStep = createStep({
  id: "resolve-work-simulation-input",
  retries: 3,
  inputSchema: workSimulationWorkflowInputSchema,
  outputSchema: workSimulationWorkflowResolvedInputSchema,
  execute: async ({ inputData, writer, runId, retryCount }) => {
    workflowLogger.info("Resolving workflow input.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      ...buildRunMeta(runId, retryCount),
    });

    const session = await prisma.simulationSession.findFirst({
      where: {
        id: inputData.sessionId,
        userId: inputData.userId,
      },
      select: {
        id: true,
        organizationId: true,
        cluster: true,
        role: true,
        generationJob: {
          select: {
            phase: true,
            message: true,
          },
        },
      },
    });

    if (!session) {
      throw new Error(
        `Simulation session "${inputData.sessionId}" was not found for user "${inputData.userId}".`,
      );
    }

    const resolvedInput = workSimulationWorkflowResolvedInputSchema.parse({
      ...inputData,
      organizationId:
        inputData.organizationId ?? session.organizationId ?? null,
      cluster: inputData.cluster ?? session.cluster ?? null,
      role: inputData.role ?? session.role ?? null,
      taskCount: inputData.taskCount,
      isGenerated: inputData.isGenerated ?? true,
      skipBilling: inputData.skipBilling ?? false,
      notifyCompletionEmail: inputData.notifyCompletionEmail ?? true,
      ownershipScope: inputData.ownershipScope ?? "TENANT",
      visibilityScope: inputData.visibilityScope ?? "INDIVIDUAL",
    });

    const initialState = await loadSimulationState(
      resolvedInput.sessionId,
      resolvedInput.userId,
    );

    await writeWorkSimulationStatusEvent(writer, {
      sessionId: resolvedInput.sessionId,
      status: "started",
      phase:
        initialState?.status.phase ??
        (session.generationJob?.phase as
          | SimulationGenerationState["status"]["phase"]
          | null) ??
        "idle",
      message:
        initialState?.status.message ??
        session.generationJob?.message ??
        "Preparing work simulation generation.",
    });

    if (initialState) {
      await writeWorkSimulationStateEvent(writer, {
        sessionId: resolvedInput.sessionId,
        state: initialState,
      });
    }

    workflowLogger.info("Workflow input resolved.", {
      sessionId: resolvedInput.sessionId,
      userId: resolvedInput.userId,
      ...buildRunMeta(runId, retryCount),
    });

    return resolvedInput;
  },
});

const bootstrapStep = createStep({
  id: "bootstrap-work-simulation",
  retries: 2,
  inputSchema: workSimulationWorkflowResolvedInputSchema,
  outputSchema: workSimulationBootstrapSchema,
  execute: async ({ inputData, writer, runId, retryCount }) => {
    workflowLogger.info("Bootstrapping workflow state.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      ...buildRunMeta(runId, retryCount),
    });

    const resolvedInput =
      workSimulationWorkflowResolvedInputSchema.parse(inputData);

    const result = await bootstrapWorkSimulation(resolvedInput, writer);

    workflowLogger.info("Workflow bootstrap complete.", {
      sessionId: resolvedInput.sessionId,
      userId: resolvedInput.userId,
      ...buildRunMeta(runId, retryCount),
    });

    return result;
  },
});

const planStep = createStep({
  id: PLAN_WORK_SIMULATION_STEP_ID,
  retries: 2,
  inputSchema: workSimulationBootstrapSchema,
  outputSchema: workSimulationPlannedSchema,
  execute: async ({ inputData, writer, runId, retryCount }) => {
    workflowLogger.info("Planning work simulation.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      taskCount: inputData.taskCount,
      ...buildRunMeta(runId, retryCount),
    });

    const result = await planWorkSimulation(inputData, writer, runId);

    workflowLogger.info("Work simulation plan completed.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      plannedTasks: result.plan.tasks.length,
      ...buildRunMeta(runId, retryCount),
    });

    return result;
  },
});

const persistPlanStep = createStep({
  id: "persist-work-simulation-plan",
  retries: 3,
  inputSchema: workSimulationPlannedSchema,
  outputSchema: workSimulationExecutionPlanSchema,
  execute: async ({ inputData, writer, runId, retryCount }) => {
    workflowLogger.info("Persisting work simulation plan.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      plannedTasks: inputData.plan.tasks.length,
      ...buildRunMeta(runId, retryCount),
    });

    const result = await persistWorkSimulationPlan(inputData, writer);

    workflowLogger.info("Work simulation plan persisted.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      taskExecutions: result.taskExecutions.length,
      ...buildRunMeta(runId, retryCount),
    });

    return result;
  },
});

const prepareTaskWorkflowInputsStep = createStep({
  id: "prepare-work-simulation-task-workflow-inputs",
  retries: 2,
  inputSchema: workSimulationExecutionPlanSchema,
  outputSchema: workSimulationTaskWorkflowInputsSchema,
  execute: async ({ inputData, runId, retryCount }) => {
    workflowLogger.info("Preparing task workflow inputs.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      taskExecutions: inputData.taskExecutions.length,
      ...buildRunMeta(runId, retryCount),
    });

    const taskInputs = inputData.taskExecutions.map((taskExecution) => {
      return {
        sessionId: inputData.sessionId,
        userId: inputData.userId,
        organizationId: inputData.organizationId,
        cluster: inputData.cluster,
        role: inputData.role,
        taskCount: inputData.taskCount,
        isGenerated: inputData.isGenerated,
        skipBilling: inputData.skipBilling,
        notifyCompletionEmail: inputData.notifyCompletionEmail,
        ownershipScope: inputData.ownershipScope,
        visibilityScope: inputData.visibilityScope,
        pdfContext: inputData.pdfContext,
        plan: inputData.plan,
        taskExecution,
      };
    });

    workflowLogger.info("Task workflow inputs prepared.", {
      sessionId: inputData.sessionId,
      userId: inputData.userId,
      taskExecutions: taskInputs.length,
      ...buildRunMeta(runId, retryCount),
    });

    return taskInputs;
  },
});

const finalizeStep = createStep({
  id: "finalize-work-simulation",
  retries: 3,
  inputSchema: workSimulationTaskResultsSchema,
  outputSchema: workSimulationWorkflowOutputSchema,
  execute: async ({ getStepResult, writer, runId, retryCount }) => {
    const executionPlan = workSimulationExecutionPlanSchema.parse(
      getStepResult("persist-work-simulation-plan"),
    );

    workflowLogger.info("Finalizing workflow generation.", {
      sessionId: executionPlan.sessionId,
      userId: executionPlan.userId,
      ...buildRunMeta(runId, retryCount),
    });

    const result = await finalizeWorkSimulation({
      input: executionPlan,
      writer,
    });

    workflowLogger.info("Workflow generation finalized.", {
      sessionId: executionPlan.sessionId,
      userId: executionPlan.userId,
      status: result.status,
      ...buildRunMeta(runId, retryCount),
    });

    return result;
  },
});

export const workSimulationGeneratorWorkflow = createWorkflow({
  id: WORK_SIMULATION_GENERATOR_WORKFLOW_ID,
  inputSchema: workSimulationWorkflowInputSchema,
  outputSchema: workSimulationWorkflowOutputSchema,
  options: {
    onError: async ({ error, steps, runId, getInitData }) => {
      let sessionId: string | undefined;
      try {
        const initData = workSimulationWorkflowInputSchema.safeParse(getInitData());
        sessionId = initData.success ? initData.data.sessionId : undefined;
      } catch {
        // getInitData may fail if workflow never started
      }

      const failedSteps = Object.entries(steps ?? {})
        .filter(([, s]) => (s as { status?: string }).status === "failed")
        .map(([id]) => id);

      workflowLogger.error("Work simulation workflow failed", {
        runId,
        sessionId,
        failedSteps,
        error: error instanceof Error ? error.message : String(error),
      });

      if (sessionId) {
        await prisma.simulationGenerationJob
          .updateMany({
            where: { sessionId },
            data: {
              phase: "error",
              message: error instanceof Error ? error.message : "Workflow failed",
            },
          })
          .catch((dbErr) =>
            workflowLogger.warn("onError: failed to update generation job", {
              sessionId,
              err: dbErr,
            }),
          );
      }
    },
  },
})
  .then(resolveInputStep)
  .then(bootstrapStep)
  .then(planStep)
  .then(persistPlanStep)
  .then(prepareTaskWorkflowInputsStep)
  .foreach(workSimulationTaskWorkflow, {
    concurrency: WORK_SIMULATION_TASK_WORKFLOW_CONCURRENCY,
  })
  .then(finalizeStep)
  .commit();
