import { createScorer } from "@mastra/core/evals";

import { evaluateRequestedSimulationStructure } from "../generation/structure";
import {
  workSimulationTaskResultsSchema,
  workSimulationWorkflowOutputSchema,
} from "../../../workflows/work-simulation/schemas";

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as UnknownRecord;
}

function resolveState(run: {
  input?: unknown;
  output?: unknown;
}) {
  const output = asRecord(run.output);
  if (!output) {
    return null;
  }

  return asRecord(output.state) ?? output;
}

function resolveRequestedTaskCount(
  run: {
    input?: unknown;
    output?: unknown;
  },
  state: UnknownRecord,
) {
  const output = asRecord(run.output);
  const input = asRecord(run.input);

  if (typeof output?.taskCount === "number") {
    return output.taskCount;
  }

  if (typeof input?.taskCount === "number") {
    return input.taskCount;
  }

  return Array.isArray(state.tasks) ? state.tasks.length : 0;
}

function evaluateRun(run: {
  input?: unknown;
  output?: unknown;
}) {
  const state = resolveState(run);
  if (!state) {
    return null;
  }

  const requestedTaskCount = resolveRequestedTaskCount(run, state);
  const evaluation = evaluateRequestedSimulationStructure(
    state as Parameters<typeof evaluateRequestedSimulationStructure>[0],
    requestedTaskCount,
  );

  return {
    evaluation,
    requestedTaskCount,
  };
}

function scoreEvaluation(
  evaluation: ReturnType<typeof evaluateRequestedSimulationStructure>,
) {
  if (evaluation.complete) {
    return 1;
  }

  const errorCount = evaluation.findings.filter(
    (finding) => finding.severity === "error",
  ).length;
  const warningCount = evaluation.findings.length - errorCount;

  return Math.max(
    0,
    1 - Math.min(errorCount + warningCount * 0.5, 4) / 4,
  );
}

export const simulationStructureScorer = createScorer({
  id: "work-simulation-structure",
  description:
    "Validate the generated work simulation structure, required scenes, and task/session metadata.",
  type: {
    input: workSimulationTaskResultsSchema as any,
    output: workSimulationWorkflowOutputSchema as any,
  },
})
  .generateScore(async ({ run }) => {
    const result = evaluateRun(run);
    if (!result) {
      return 1;
    }

    return scoreEvaluation(result.evaluation);
  })
  .generateReason(async ({ run }) => {
    const result = evaluateRun(run);
    if (!result) {
      return "No work simulation state available for structure scoring.";
    }

    return JSON.stringify({
      pass: result.evaluation.complete,
      score: scoreEvaluation(result.evaluation),
      requestedTaskCount: result.requestedTaskCount,
      sceneTypeCounts: result.evaluation.sceneTypeCounts,
      issues: result.evaluation.issues,
      ruleChecks: result.evaluation.findings,
    });
  });
