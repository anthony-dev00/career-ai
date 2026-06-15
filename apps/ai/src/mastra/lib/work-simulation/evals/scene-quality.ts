import {
  createCompletenessScorer,
  createKeywordCoverageScorer,
  createPromptAlignmentScorerLLM,
} from "@mastra/evals/scorers/prebuilt";
import {
  createAgentTestRun,
  createTestMessage,
} from "@mastra/evals/scorers/utils";

import { workSimulationLogger } from "../../../logger";

const ENABLE_SCORERS = (() => {
  const value = process.env.WORK_SIM_SCORERS_ENABLED?.trim().toLowerCase();
  if (!value) {
    return true;
  }
  return value === "true" || value === "1" || value === "yes";
})();

const ENABLE_LLM_SCORER = (() => {
  const value = process.env.WORK_SIM_SCORERS_LLM_ENABLED?.trim().toLowerCase();
  return value === "true" || value === "1" || value === "yes";
})();

const MAX_OUTPUT_CHARS = 12_000;
const MAX_SCORER_TARGET = 6;

const completionScorer = createCompletenessScorer();
const keywordCoverageScorer = createKeywordCoverageScorer();

const promptAlignmentScorer = ENABLE_LLM_SCORER
  ? createPromptAlignmentScorerLLM({
      model: resolveEvalModel(),
      options: {
        evaluationMode: "user",
      },
    })
  : null;

type SceneKind = "DESCRIPTION" | "CHOICE" | "CLASSIFY" | "INTERACTION";

export type SceneQualityEvaluationInput = {
  sceneType: SceneKind;
  prompt: string;
  outputText: string;
  cluster: string | null;
  role: string | null;
  taskReference: string;
  taskId: string;
  sessionId: string;
};

export type SceneQualityFinding = {
  ruleKey: string;
  severity: "error" | "warning";
  message: string;
  expected?: number;
  actual?: number;
};

export type SceneQualityEvaluation = {
  pass: boolean;
  score: number;
  findings: SceneQualityFinding[];
};

function resolveEvalModel() {
  const raw =
    process.env.WORK_SIM_SCORER_MODEL ??
    process.env.OPENAI_THINKING_MODEL ??
    process.env.OPENAI_MODEL ??
    "gpt-5-mini";

  if (raw.includes("/")) {
    return raw;
  }

  return `openai/${raw}`;
}

function normalizeText(value: string) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= MAX_OUTPUT_CHARS) {
    return normalized;
  }
  return normalized.slice(0, MAX_OUTPUT_CHARS);
}

function sentenceWordCounts(value: string) {
  const sentences = value.match(/[^.!?]+[.!?]+/g) ?? [];
  return sentences
    .map((sentence) => sentence.trim().split(/\s+/).filter(Boolean).length)
    .filter((count) => count > 0);
}

function countParagraphsWithDenseSentences(value: string) {
  return value
    .split(/\n\s*\n/g)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .filter((paragraph) => {
      const sentenceCount = (paragraph.match(/[^.!?]+[.!?]+/g) ?? []).length;
      return sentenceCount > 3;
    }).length;
}

function deterministicWarnings(
  outputText: string,
  sceneType: SceneKind,
): SceneQualityFinding[] {
  const warnings: SceneQualityFinding[] = [];
  const normalized = normalizeText(outputText);
  const wordCount = normalized.split(/\s+/).filter(Boolean).length;

  if (sceneType === "DESCRIPTION" && wordCount < 200) {
    warnings.push({
      ruleKey: "description_min_words",
      severity: "warning",
      message: `Description output is short (${wordCount} words). Target is 200+ words.`,
      expected: 200,
      actual: wordCount,
    });
  }

  const wordsPerSentence = sentenceWordCounts(normalized);
  if (wordsPerSentence.length > 0) {
    const average =
      wordsPerSentence.reduce((sum, value) => sum + value, 0) /
      wordsPerSentence.length;

    if (average > 18) {
      warnings.push({
        ruleKey: "average_sentence_length",
        severity: "warning",
        message: `Average sentence length is ${average.toFixed(1)} words (target <= 18).`,
        expected: 18,
        actual: Number(average.toFixed(1)),
      });
    }
  }

  const denseParagraphs = countParagraphsWithDenseSentences(outputText);
  if (denseParagraphs > 0) {
    warnings.push({
      ruleKey: "dense_paragraphs",
      severity: "warning",
      message: `${denseParagraphs} paragraph(s) contain more than 3 sentences.`,
      expected: 0,
      actual: denseParagraphs,
    });
  }

  const bannedPhrases = [
    "you cannot feel",
    "you can't feel",
    "you cannot touch",
    "you can't touch",
    "you cannot hear",
    "you can't hear",
    "as an ai",
    "this platform cannot",
  ];
  const lower = normalized.toLowerCase();

  for (const phrase of bannedPhrases) {
    if (lower.includes(phrase)) {
      warnings.push({
        ruleKey: "banned_phrase",
        severity: "warning",
        message: `Banned phrase detected: "${phrase}".`,
      });
    }
  }

  return warnings;
}

function clampScore(value: number | null) {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }

  if (value < 0) {
    return 0;
  }

  if (value > 1) {
    return 1;
  }

  return value;
}

async function runScorerScore(params: {
  scorer: {
    run: (input: {
      runId: string;
      input: ReturnType<typeof createAgentTestRun>["input"];
      output: ReturnType<typeof createAgentTestRun>["output"];
    }) => Promise<{ score: number }>;
  };
  run: ReturnType<typeof createAgentTestRun>;
  runId: string;
}) {
  const result = await params.scorer.run({
    runId: params.runId,
    input: params.run.input,
    output: params.run.output,
  });

  return clampScore(Number(result.score));
}

export async function evaluateSceneQualityFindings(
  input: SceneQualityEvaluationInput,
): Promise<SceneQualityEvaluation> {
  if (!ENABLE_SCORERS) {
    return {
      pass: true,
      score: 1,
      findings: [],
    };
  }

  const promptText = normalizeText(input.prompt);
  const outputText = normalizeText(input.outputText);
  if (!outputText.length) {
    return {
      pass: false,
      score: 0,
      findings: [
        {
          ruleKey: "empty_output_text",
          severity: "warning",
          message: "No generated output text available for scene quality checks.",
        },
      ],
    };
  }

  const run = createAgentTestRun({
    inputMessages: [
      createTestMessage({
        role: "user",
        content: promptText,
      }),
    ],
    output: [
      createTestMessage({
        role: "assistant",
        content: outputText,
      }),
    ],
  });

  const baseRunId = `${input.sessionId}:${input.taskId}:${input.sceneType}`.toLowerCase();
  const findings: SceneQualityFinding[] = [
    ...deterministicWarnings(outputText, input.sceneType),
  ];

  try {
    const completenessScore = await runScorerScore({
      scorer: completionScorer,
      run,
      runId: `${baseRunId}:completeness`,
    });

    if (completenessScore !== null && completenessScore < 0.45) {
      findings.push({
        ruleKey: "completeness_score",
        severity: "warning",
        message: `Completeness scorer is low (${completenessScore.toFixed(2)}).`,
        expected: 0.45,
        actual: Number(completenessScore.toFixed(2)),
      });
    }
  } catch (error) {
    findings.push({
      ruleKey: "completeness_scorer_failed",
      severity: "warning",
      message: `Completeness scorer failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }

  try {
    const keywordScore = await runScorerScore({
      scorer: keywordCoverageScorer,
      run,
      runId: `${baseRunId}:keywords`,
    });

    if (keywordScore !== null && keywordScore < 0.35) {
      findings.push({
        ruleKey: "keyword_coverage_score",
        severity: "warning",
        message: `Keyword coverage scorer is low (${keywordScore.toFixed(2)}).`,
        expected: 0.35,
        actual: Number(keywordScore.toFixed(2)),
      });
    }
  } catch (error) {
    findings.push({
      ruleKey: "keyword_coverage_scorer_failed",
      severity: "warning",
      message: `Keyword coverage scorer failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }

  if (promptAlignmentScorer) {
    try {
      const alignmentScore = await runScorerScore({
        scorer: promptAlignmentScorer,
        run,
        runId: `${baseRunId}:alignment`,
      });

      if (alignmentScore !== null && alignmentScore < 0.6) {
        findings.push({
          ruleKey: "prompt_alignment_score",
          severity: "warning",
          message: `Prompt alignment scorer is low (${alignmentScore.toFixed(2)}).`,
          expected: 0.6,
          actual: Number(alignmentScore.toFixed(2)),
        });
      }
    } catch (error) {
      findings.push({
        ruleKey: "prompt_alignment_scorer_failed",
        severity: "warning",
        message: `Prompt alignment scorer failed: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  const score = Math.max(
    0,
    1 - Math.min(findings.length, MAX_SCORER_TARGET) / MAX_SCORER_TARGET,
  );

  return {
    pass: findings.length === 0,
    score: Number(score.toFixed(2)),
    findings,
  };
}

export function queueSceneQualityEvaluation(input: SceneQualityEvaluationInput) {
  if (!ENABLE_SCORERS) {
    return;
  }

  setImmediate(() => {
    void evaluateSceneQualityFindings(input)
      .then((result) => {
        if (result.pass) {
          return;
        }

        workSimulationLogger.warn("Scene quality scorer warnings.", {
          sceneType: input.sceneType,
          sessionId: input.sessionId,
          taskId: input.taskId,
          taskReference: input.taskReference,
          cluster: input.cluster,
          role: input.role,
          findings: result.findings,
          score: result.score,
        });
      })
      .catch((error) => {
        workSimulationLogger.warn("Scene quality evaluation failed.", {
          sceneType: input.sceneType,
          sessionId: input.sessionId,
          taskId: input.taskId,
          taskReference: input.taskReference,
          error: error instanceof Error ? error.message : String(error),
        });
      });
  });
}

