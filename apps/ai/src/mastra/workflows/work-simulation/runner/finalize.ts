import type { WorkSimulationWriter } from "../../../lib/work-simulation/runtime";

import { workSimulationLogger } from "../../../logger";
import { evaluateRequestedSimulationStructure } from "../../../lib/work-simulation/generation/structure";
import { handlePostCompletionSideEffects } from "../../../lib/work-simulation/persistence/completion";
import { updateContextStatus } from "../../../lib/work-simulation/persistence/job-state";
import { loadSimulationState } from "../../../lib/work-simulation/persistence/load-state";
import { createGenerationContext } from "../../../lib/work-simulation/runtime-context";
import { workSimulationWorkflowOutputSchema } from "../schemas";
import type { ExecutionPlanData } from "./types";

export async function finalizeWorkSimulation(params: {
  input: ExecutionPlanData;
  writer?: WorkSimulationWriter;
}) {
  const state = await loadSimulationState(
    params.input.sessionId,
    params.input.userId,
  );
  if (!state) {
    throw new Error(
      `Unable to load simulation state for session "${params.input.sessionId}" during finalization.`,
    );
  }

  const context = await createGenerationContext({
    input: params.input,
    state,
    pdfContext: params.input.pdfContext,
    completionSummary: params.input.plan.completionSummary,
  });

  const evaluation = evaluateRequestedSimulationStructure(
    context.state,
    params.input.taskCount,
  );
  if (!evaluation.complete) {
    workSimulationLogger.warn(
      "Work simulation completed with validation findings.",
      {
        sessionId: context.sessionId,
        userId: context.userId,
        requestedTaskCount: params.input.taskCount,
        issues: evaluation.issues,
        findings: evaluation.findings,
      },
    );
  }

  context.status = "completed";
  context.error = undefined;
  context.completedAt = new Date();
  await updateContextStatus(
    context,
    "completed",
    params.writer,
    params.input.plan.completionSummary,
  );
  await handlePostCompletionSideEffects(params.input);

  return workSimulationWorkflowOutputSchema.parse({
    sessionId: context.sessionId,
    userId: context.userId,
    taskCount: params.input.taskCount,
    status: "completed",
    phase: context.state.status.phase,
    message: context.state.status.message ?? null,
    error: null,
    state: context.state,
  });
}

