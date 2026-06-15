import { createScorer } from "@mastra/core/evals";
import { z } from "zod";

import { workSimulationLogger } from "../../../logger";
import {
  taskChoiceGenerationSchema,
  taskClassifyGenerationSchema,
  taskDescriptionExecutionSchema,
  taskInteractionGenerationSchema,
  taskWorkflowInputSchema,
} from "../../../workflows/work-simulation/schemas";
import {
  evaluateSceneQualityFindings,
  type SceneQualityEvaluationInput,
} from "./scene-quality";

type UnknownRecord = Record<string, unknown>;

const sceneGenerationScorerInputSchema = z.union([
  taskWorkflowInputSchema,
  taskDescriptionExecutionSchema,
]);

const sceneGenerationScorerOutputSchema = z.union([
  taskDescriptionExecutionSchema,
  taskChoiceGenerationSchema,
  taskClassifyGenerationSchema,
  taskInteractionGenerationSchema,
]);

function asRecord(value: unknown): UnknownRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as UnknownRecord;
}

function toSummaryText(sceneType: SceneQualityEvaluationInput["sceneType"], draft: UnknownRecord | null) {
  if (!draft) {
    return "";
  }

  const title = typeof draft.title === "string" ? draft.title : "";
  const description = typeof draft.description === "string" ? draft.description : "";

  if (sceneType === "DESCRIPTION") {
    const markdown =
      typeof draft.markdown === "string" ? draft.markdown : "";

    return [title, description, markdown].join("\n");
  }

  if (sceneType === "CHOICE") {
    const content = asRecord(draft.content);
    const stages = Array.isArray(content?.stages)
      ? content.stages
      : [];

    const stageLines = stages
      .map((stage: unknown) => {
        if (!stage || typeof stage !== "object") {
          return "";
        }

        const typed = stage as UnknownRecord;
        const question = typeof typed.question === "string" ? typed.question : "";
        const options = Array.isArray(typed.options)
          ? typed.options
              .map((item) => (typeof item === "string" ? item : item?.label))
              .filter(Boolean)
              .join(" | ")
          : "";
        return [question, options].filter(Boolean).join(" ");
      })
      .filter(Boolean);

    return [title, description, ...stageLines].join("\n");
  }

  if (sceneType === "CLASSIFY") {
    const content = draft.content;
    if (!content || typeof content !== "object") {
      return [title, description].join("\n");
    }

    const typedContent = content as UnknownRecord;
    const bins = Array.isArray(typedContent.bins)
      ? typedContent.bins.map((bin) =>
          typeof bin === "string" ? bin : `${bin?.name ?? ""}`.trim(),
        )
      : [];
    const items = Array.isArray(typedContent.items)
      ? typedContent.items.map((item) =>
          typeof item === "string" ? item : `${item?.name ?? ""}`.trim(),
        )
      : [];
    return [title, description, ...bins, ...items].join("\n");
  }

  const content = draft.content;
  if (!content || typeof content !== "object") {
    return [title, description].join("\n");
  }

  const typedContent = content as UnknownRecord;
  const briefing = typedContent.briefing;

  const briefingLines = [];
  if (briefing && typeof briefing === "object") {
    const typedBriefing = briefing as UnknownRecord;
    const opening = typedBriefing.opening;
    const tone = typedBriefing.tone;
    if (typeof opening === "string") {
      briefingLines.push(opening);
    }
    if (typeof tone === "string") {
      briefingLines.push(tone);
    }
  }

  const objectiveLabels = Array.isArray(typedContent.objectives)
    ? typedContent.objectives.map((entry) => entry?.label).filter(Boolean)
    : [];

  return [title, description, ...briefingLines, ...objectiveLabels].join("\n");
}

function resolveTaskExecution(input: UnknownRecord | null) {
  const taskExecution = input?.taskExecution;
  if (!taskExecution || typeof taskExecution !== "object") {
    return null;
  }

  const typed = taskExecution as UnknownRecord;
  return {
    taskId: typeof typed.taskId === "string" ? typed.taskId : "",
    taskReference:
      typeof typed.reference === "string"
        ? typed.reference
        : typeof (typed as UnknownRecord).taskReference === "string"
          ? `${(typed as UnknownRecord).taskReference}`
          : "",
  };
}

function buildInputFromRun(run: {
  input?: unknown;
  output?: unknown;
}): SceneQualityEvaluationInput | null {
  const output = asRecord(run.output);
  const input = asRecord(run.input);
  const sceneStatus = asRecord(output?.sceneStatus);

  if (
    sceneStatus?.status === "existing" ||
    sceneStatus?.status === "skipped"
  ) {
    return null;
  }

  const sessionId =
    typeof output?.sessionId === "string"
      ? output.sessionId
      : typeof input?.sessionId === "string"
        ? input.sessionId
        : "";

  const cluster =
    typeof input?.cluster === "string" ? input.cluster : null;
  const role = typeof input?.role === "string" ? input.role : null;

  const execution = resolveTaskExecution(output ?? input);
  const taskId = execution?.taskId ?? "";
  const taskReference = execution?.taskReference ?? "";

  if (!sessionId || !taskId) {
    return null;
  }

  const prompt =
    typeof output?.generationPrompt === "string"
      ? output.generationPrompt
      : typeof input?.generationPrompt === "string"
        ? input.generationPrompt
        : "";

  let sceneType: SceneQualityEvaluationInput["sceneType"] | null = null;
  let draft: UnknownRecord | null = null;

  if (typeof output?.descriptionDraft === "object") {
    sceneType = "DESCRIPTION";
    draft = asRecord(output.descriptionDraft);
  } else if (typeof output?.draft === "object") {
    draft = asRecord(output.draft);
    const sceneStatus = asRecord(output.sceneStatus);
    const extracted = typeof sceneStatus?.sceneType === "string"
      ? sceneStatus.sceneType
      : "";
    if (extracted === "CHOICE" || extracted === "CLASSIFY" || extracted === "INTERACTION") {
      sceneType = extracted;
    }
  }

  if (!sceneType) {
    const sceneStatus = asRecord(output?.sceneStatus);
    if (sceneStatus?.sceneType === "DESCRIPTION") {
      sceneType = "DESCRIPTION";
    } else if (sceneStatus?.sceneType === "CHOICE") {
      sceneType = "CHOICE";
    } else if (sceneStatus?.sceneType === "CLASSIFY") {
      sceneType = "CLASSIFY";
    } else if (sceneStatus?.sceneType === "INTERACTION") {
      sceneType = "INTERACTION";
    }
  }

  if (!sceneType) {
    return null;
  }

  const outputText = toSummaryText(sceneType, draft);
  if (!outputText.trim()) {
    return null;
  }

  return {
    sceneType,
    prompt,
    outputText,
    cluster,
    role,
    taskReference,
    taskId,
    sessionId,
  };
}

export const simulationContentQualityScorer = createScorer({
  id: "work-simulation-content-quality",
  description: "Validate generated scene content quality via existing quality heuristics.",
  type: {
    input: sceneGenerationScorerInputSchema as any,
    output: sceneGenerationScorerOutputSchema as any,
  },
})
  .generateScore(async ({ run }) => {
    const evaluation = buildInputFromRun(run);
    if (!evaluation) {
      return 1;
    }

    const result = await evaluateSceneQualityFindings(evaluation);
    if (!result.pass) {
      workSimulationLogger.warn("Scene quality scoring issues", {
        sessionId: evaluation.sessionId,
        taskId: evaluation.taskId,
        sceneType: evaluation.sceneType,
        findings: result.findings,
      });
    }

    return result.score;
  })
  .generateReason(async ({ run }) => {
    const evaluation = buildInputFromRun(run);
    if (!evaluation) {
      return "No scene output available for scoring.";
    }

    const result = await evaluateSceneQualityFindings(evaluation);
    return JSON.stringify({
      pass: result.pass,
      ruleChecks: result.findings,
      score: result.score,
      sceneType: evaluation.sceneType,
      taskId: evaluation.taskId,
      sessionId: evaluation.sessionId,
    });
  });
