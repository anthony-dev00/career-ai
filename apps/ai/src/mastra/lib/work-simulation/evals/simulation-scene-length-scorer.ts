import { createScorer } from "@mastra/core/evals";
import { z } from "zod";

import {
  taskChoiceGenerationSchema,
  taskClassifyGenerationSchema,
  taskDescriptionExecutionSchema,
  taskInteractionGenerationSchema,
  taskWorkflowInputSchema,
  workSimulationTaskResultsSchema,
  workSimulationWorkflowOutputSchema,
} from "../../../workflows/work-simulation/schemas";
import { type RequiredSceneType } from "../generation/constants";

const SCENE_LENGTH_TARGETS: Record<
  RequiredSceneType,
  {
    minWords: number;
    maxWords: number;
    minChars: number;
    maxChars: number;
  }
> = {
  DESCRIPTION: {
    minWords: 200,
    maxWords: 12000,
    minChars: 500,
    maxChars: 100_000,
  },
  CHOICE: {
    minWords: 80,
    maxWords: 8_000,
    minChars: 220,
    maxChars: 80_000,
  },
  CLASSIFY: {
    minWords: 80,
    maxWords: 8_000,
    minChars: 220,
    maxChars: 80_000,
  },
  INTERACTION: {
    minWords: 120,
    maxWords: 12_000,
    minChars: 300,
    maxChars: 120_000,
  },
};

type UnknownRecord = Record<string, unknown>;
type SceneLengthFinding = {
  ruleKey: string;
  severity: "error" | "warning";
  message: string;
  expected?: number;
  actual?: number;
};
type SceneLengthEvaluation = {
  sceneType: RequiredSceneType;
  sceneId: string;
  taskId: string;
  findings: SceneLengthFinding[];
};

const sceneLengthScorerInputSchema = z.union([
  taskWorkflowInputSchema,
  taskDescriptionExecutionSchema,
  workSimulationTaskResultsSchema,
]);

const sceneLengthScorerOutputSchema = z.union([
  taskDescriptionExecutionSchema,
  taskChoiceGenerationSchema,
  taskClassifyGenerationSchema,
  taskInteractionGenerationSchema,
  workSimulationWorkflowOutputSchema,
]);

function asRecord(value: unknown): UnknownRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as UnknownRecord;
}

function collectWordCount(value: string) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

function asSceneType(value: unknown): RequiredSceneType | null {
  if (
    value === "DESCRIPTION" ||
    value === "CHOICE" ||
    value === "CLASSIFY" ||
    value === "INTERACTION"
  ) {
    return value;
  }

  return null;
}

function extractOutputTextForScene(
  scene: UnknownRecord,
  sceneType: RequiredSceneType,
): string {
  if (sceneType === "DESCRIPTION") {
    const title = typeof scene.title === "string" ? scene.title : "";
    const description = typeof scene.description === "string" ? scene.description : "";
    const markdown = typeof scene.markdown === "string" ? scene.markdown : "";
    return [title, description, markdown].join("\n");
  }

  const title = typeof scene.title === "string" ? scene.title : "";
  const description = typeof scene.description === "string" ? scene.description : "";
  const content = asRecord(scene.content);
  if (!content) {
    return [title, description].join("\n");
  }

  if (sceneType === "CHOICE") {
    const stages = Array.isArray(content.stages)
      ? content.stages
      : [];
    const stageText = stages
      .map((stage) => {
        if (!stage || typeof stage !== "object") {
          return "";
        }
        const typed = stage as UnknownRecord;
        const question = typeof typed.question === "string" ? typed.question : "";
        const options = Array.isArray(typed.options)
          ? typed.options
              .map((entry) => `${entry?.label ?? entry?.text ?? ""}`.trim())
              .filter(Boolean)
              .join(" | ")
          : "";
        return [question, options].filter(Boolean).join(" ");
      })
      .filter(Boolean)
      .join("\n");
    return [title, description, stageText].join("\n");
  }

  if (sceneType === "CLASSIFY") {
    const bins = Array.isArray(content.bins)
      ? content.bins.map((entry) => `${entry?.name ?? ""}`.trim()).filter(Boolean)
      : [];
    const items = Array.isArray(content.items)
      ? content.items.map((entry) => `${entry?.name ?? ""}`.trim()).filter(Boolean)
      : [];
    return [title, description, ...bins, ...items].join("\n");
  }

  const briefing = asRecord(content.briefing);
  const summaryParts = [title, description];
  if (briefing?.opening) {
    summaryParts.push(String(briefing.opening));
  }
  if (briefing?.setting) {
    summaryParts.push(String(briefing.setting));
  }
  if (briefing?.next) {
    summaryParts.push(String(briefing.next));
  }
  if (Array.isArray(content.objectives)) {
    for (const obj of content.objectives) {
      if (obj && typeof obj === "object" && typeof obj.label === "string") {
        summaryParts.push(obj.label);
      }
    }
  }

  return summaryParts.join("\n");
}

function evaluateSingleScene(sceneType: RequiredSceneType, text: string) {
  const criteria = SCENE_LENGTH_TARGETS[sceneType];
  const target = criteria;
  const wordCount = collectWordCount(text);
  const charCount = text.length;
  const findings: SceneLengthFinding[] = [];

  if (wordCount < target.minWords) {
    findings.push({
      ruleKey: `${sceneType.toLowerCase()}_min_word_count`,
      severity: "warning",
      message: `${sceneType} scene has ${wordCount} words; expected at least ${target.minWords}.`,
      expected: target.minWords,
      actual: wordCount,
    });
  }

  if (wordCount > target.maxWords) {
    findings.push({
      ruleKey: `${sceneType.toLowerCase()}_max_word_count`,
      severity: "warning",
      message: `${sceneType} scene has ${wordCount} words; expected at most ${target.maxWords}.`,
      expected: target.maxWords,
      actual: wordCount,
    });
  }

  if (charCount < target.minChars) {
    findings.push({
      ruleKey: `${sceneType.toLowerCase()}_min_char_count`,
      severity: "warning",
      message: `${sceneType} scene has ${charCount} characters; expected at least ${target.minChars}.`,
      expected: target.minChars,
      actual: charCount,
    });
  }

  if (charCount > target.maxChars) {
    findings.push({
      ruleKey: `${sceneType.toLowerCase()}_max_char_count`,
      severity: "warning",
      message: `${sceneType} scene has ${charCount} characters; expected at most ${target.maxChars}.`,
      expected: target.maxChars,
      actual: charCount,
    });
  }

  return findings;
}

function buildPersistedScenePayload(
  scene: UnknownRecord,
  sceneType: RequiredSceneType,
) {
  const title = typeof scene.title === "string" ? scene.title : "";
  const description =
    typeof scene.description === "string" ? scene.description : "";

  if (sceneType === "DESCRIPTION") {
    const document = asRecord(scene.descriptionDocument);
    return {
      title,
      description,
      markdown:
        typeof document?.markdown === "string"
          ? document.markdown
          : typeof document?.content === "string"
            ? document.content
            : "",
    };
  }

  if (sceneType === "CHOICE") {
    const choice = asRecord(scene.choice);
    return {
      title,
      description,
      content: asRecord(choice?.content) ?? choice ?? {},
    };
  }

  if (sceneType === "CLASSIFY") {
    const classify = asRecord(scene.classify);
    return {
      title,
      description,
      content: asRecord(classify?.content) ?? classify ?? {},
    };
  }

  const interaction = asRecord(scene.interaction);
  return {
    title,
    description,
    content: asRecord(interaction?.content) ?? interaction ?? {},
  };
}

function buildFindingsFromState(
  state: UnknownRecord,
): SceneLengthEvaluation[] {
  const tasks = Array.isArray(state.tasks) ? state.tasks : [];
  const result: SceneLengthEvaluation[] = [];

  for (const task of tasks) {
    if (!task || typeof task !== "object") {
      continue;
    }

    const typedTask = task as UnknownRecord;
    const taskId = typeof typedTask.id === "string" ? typedTask.id : "";
    const scenes = Array.isArray(typedTask.scenes) ? typedTask.scenes : [];
    for (const scene of scenes) {
      if (!scene || typeof scene !== "object") {
        continue;
      }

      const typedScene = scene as UnknownRecord;
      const sceneType = asSceneType(typedScene.type);
      if (sceneType) {
        const sceneId = typeof typedScene.id === "string" ? typedScene.id : "";
        const payload = buildPersistedScenePayload(typedScene, sceneType);
        const outputText = extractOutputTextForScene(payload, sceneType);
        const findings = evaluateSingleScene(sceneType, outputText);
        if (findings.length > 0) {
          result.push({
            sceneType,
            sceneId,
            taskId,
            findings,
          });
        }
      }
    }
  }

  return result;
}

function buildFindingsFromStep(
  output: UnknownRecord,
  input?: UnknownRecord | null,
): SceneLengthEvaluation[] {
  const sceneStatus = asRecord(output.sceneStatus);
  const sceneType = asSceneType(sceneStatus?.sceneType);
  const status = sceneStatus?.status;

  if (
    !sceneType ||
    status === "existing" ||
    status === "skipped"
  ) {
    return [];
  }

  const taskExecution =
    asRecord(output.taskExecution) ?? asRecord(input?.taskExecution);
  const taskId =
    typeof taskExecution?.taskId === "string" ? taskExecution.taskId : "";
  const draft =
    sceneType === "DESCRIPTION"
      ? asRecord(output.descriptionDraft)
      : asRecord(output.draft);

  if (!draft) {
    return [];
  }

  const findings = evaluateSingleScene(
    sceneType,
    extractOutputTextForScene(draft, sceneType),
  );

  if (findings.length === 0) {
    return [];
  }

  return [
    {
      sceneType,
      sceneId: "",
      taskId,
      findings,
    },
  ];
}

function collectFindings(run: {
  input?: unknown;
  output?: unknown;
}) {
  const output = asRecord(run.output);
  if (!output) {
    return null;
  }

  const state = asRecord(output.state);
  const input = asRecord(run.input);
  return state
    ? buildFindingsFromState(state)
    : buildFindingsFromStep(output, input);
}

function scoreFindings(allFindings: SceneLengthEvaluation[]) {
  const findingCount = allFindings.reduce(
    (sum, entry) => sum + entry.findings.length,
    0,
  );

  if (findingCount === 0) {
    return 1;
  }

  return Math.max(0, 1 - Math.min(findingCount, 4) / 4);
}

export const simulationSceneLengthScorer = createScorer({
  id: "work-simulation-scene-length",
  description:
    "Track scene-level minimum and maximum content length constraints for generated scene outputs.",
  type: {
    input: sceneLengthScorerInputSchema as any,
    output: sceneLengthScorerOutputSchema as any,
  },
})
  .generateScore(async ({ run }) => {
    const allFindings = collectFindings(run);
    if (!allFindings) {
      return 1;
    }

    return scoreFindings(allFindings);
  })
  .generateReason(async ({ run }) => {
    const allFindings = collectFindings(run);
    if (!allFindings) {
      return "No scene output available for scoring.";
    }

    return JSON.stringify({
      pass: allFindings.length === 0,
      score: scoreFindings(allFindings),
      reason: "scene_length_evaluations",
      totalFindings: allFindings.reduce(
        (sum, entry) => sum + entry.findings.length,
        0,
      ),
      scenes: allFindings,
    });
  });
