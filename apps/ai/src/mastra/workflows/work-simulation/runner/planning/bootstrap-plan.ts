import type {
  WorkSimulationRunInput,
  WorkSimulationWriter,
} from "../../../../lib/work-simulation/runtime";
import type { WorkSimulationPlan } from "../../../../lib/work-simulation/generation/agent-schemas";
import type { PdfContextMatch } from "../../../../lib/work-simulation/search/search-pdf-context";

import { workSimulationLogger } from "../../../../logger";
import { mastraStorage } from "../../../../storage";
import { createWorkSimulationPlannerAgent } from "../../../../agents/work-simulation";
import { SOURCE_MODULES } from "@thorneai/cost-sink";

import { runStructuredAgent } from "../../../../lib/work-simulation/agent-runner";
import { createRawWorkSimulationPlanSchema } from "../../../../lib/work-simulation/generation/agent-schemas";
import { normalizeWorkSimulationPlan } from "../../../../lib/work-simulation/generation/output-normalization";
import { buildPlannerPrompt } from "../../../../lib/work-simulation/generation/planner-prompt";
import { slugify } from "../../../../lib/work-simulation/generation/utils";
import {
  emitContextState,
  persistGenerationContext,
  updateContextStatus,
} from "../../../../lib/work-simulation/persistence/job-state";
import { loadSimulationState } from "../../../../lib/work-simulation/persistence/load-state";
import { createGenerationContext } from "../../../../lib/work-simulation/runtime-context";
import { buildPlanningAgentTools } from "../../../../tools/work-simulation/agent-tools";
import {
  PLAN_WORK_SIMULATION_STEP_ID,
  WORK_SIMULATION_GENERATOR_WORKFLOW_ID,
} from "../../constants";
import { workSimulationPlannedSchema } from "../../schemas";
import type { BootstrapData, PlannedData } from "../types";

function resolveWorkingPhase(
  state: BootstrapData["state"],
): BootstrapData["state"]["status"]["phase"] {
  const hasSessionMetadata =
    Boolean(state.session.name) ||
    Boolean(state.session.description) ||
    Boolean(state.session.goal);
  const hasTasks = state.tasks.length > 0;
  const hasScenes = state.tasks.some((task) => task.scenes.length > 0);

  if (hasScenes) {
    return "scenes";
  }

  if (hasTasks) {
    return "tasks";
  }

  if (hasSessionMetadata) {
    return "session";
  }

  return "idle";
}

function normalizeStateForWorkflowRun(
  state: BootstrapData["state"],
): BootstrapData["state"] {
  return {
    ...state,
    status: {
      phase: resolveWorkingPhase(state),
      message: null,
    },
  };
}

async function loadPersistedPlanForRun(runId: string) {
  try {
    await mastraStorage.init();
  } catch (error) {
    workSimulationLogger.warn(
      "Mastra storage init failed while loading workflow snapshot; skipping persisted plan reuse.",
      {
        runId,
        error: error instanceof Error ? error.message : String(error),
      },
    );
    return null;
  }

  const workflows = await mastraStorage.getStore("workflows");
  if (!workflows) {
    return null;
  }

  const snapshot = await workflows.loadWorkflowSnapshot({
    workflowName: WORK_SIMULATION_GENERATOR_WORKFLOW_ID,
    runId,
  });
  const stepResult = snapshot?.context?.[PLAN_WORK_SIMULATION_STEP_ID];
  if (
    !stepResult ||
    stepResult.status !== "success" ||
    typeof stepResult !== "object" ||
    !("output" in stepResult)
  ) {
    return null;
  }

  const parsed = workSimulationPlannedSchema.safeParse(stepResult.output);
  if (!parsed.success) {
    return null;
  }

  workSimulationLogger.info(
    "Loaded persisted work simulation plan from workflow snapshot.",
    {
      runId,
    },
  );

  return parsed.data;
}

function ensureUniqueTaskReferences(plan: WorkSimulationPlan) {
  const references = new Set<string>();

  plan.tasks.forEach((task) => {
    const normalizedReference = slugify(task.reference);
    if (!normalizedReference.length) {
      throw new Error(`Task reference "${task.reference}" is invalid.`);
    }

    if (references.has(normalizedReference)) {
      throw new Error(`Task reference "${task.reference}" is duplicated.`);
    }

    references.add(normalizedReference);
  });
}

export async function bootstrapWorkSimulation(
  input: WorkSimulationRunInput,
  writer?: WorkSimulationWriter,
): Promise<BootstrapData> {
  const state = await loadSimulationState(input.sessionId, input.userId);
  if (!state) {
    throw new Error(
      `Unable to load simulation state for session "${input.sessionId}".`,
    );
  }

  const pdfContext: PdfContextMatch[] = [];
  const context = await createGenerationContext({
    input,
    state: normalizeStateForWorkflowRun(state),
    pdfContext,
    status: "idle",
    completionRequested: false,
  });

  await persistGenerationContext(context);
  await emitContextState(context, writer, "started");

  return {
    ...input,
    state: context.state,
    pdfContext,
  };
}

export async function planWorkSimulation(
  bootstrap: BootstrapData,
  writer?: WorkSimulationWriter,
  runId?: string,
): Promise<PlannedData> {
  if (runId) {
    const persistedPlan = await loadPersistedPlanForRun(runId);
    if (persistedPlan) {
      workSimulationLogger.info(
        "Reusing persisted work simulation plan from workflow snapshot.",
        {
          sessionId: bootstrap.sessionId,
          userId: bootstrap.userId,
          runId,
          plannedTasks: persistedPlan.plan.tasks.length,
        },
      );
      return persistedPlan;
    }
  }

  const context = await createGenerationContext({
    input: bootstrap,
    state: bootstrap.state,
    pdfContext: bootstrap.pdfContext,
  });

  await updateContextStatus(
    context,
    "session",
    writer,
    "Planning session metadata and task outline...",
  );

  const plannerAgent = createWorkSimulationPlannerAgent(
    buildPlanningAgentTools({
      cluster: bootstrap.cluster,
      role: bootstrap.role,
    }),
  );

  const rawPlan = await runStructuredAgent({
    agent: plannerAgent,
    prompt: buildPlannerPrompt({
      cluster: bootstrap.cluster,
      role: bootstrap.role,
      taskCount: bootstrap.taskCount,
      state: bootstrap.state,
      pdfContext: bootstrap.pdfContext,
    }),
    schema: createRawWorkSimulationPlanSchema(bootstrap.taskCount),
    serviceName: "Work simulation planner",
    tenantId: bootstrap.organizationId ?? undefined,
    userId: bootstrap.userId ?? undefined,
    promptTemplate: "work-simulation.planner",
    sourceModule: SOURCE_MODULES.WORK_SIM_SCENE_PLANNING_LLM,
  });

  const plan = normalizeWorkSimulationPlan({
    raw: rawPlan,
    taskCount: bootstrap.taskCount,
    cluster: bootstrap.cluster,
    role: bootstrap.role,
    state: bootstrap.state,
  });

  ensureUniqueTaskReferences(plan);

  return {
    ...bootstrap,
    plan,
  };
}

