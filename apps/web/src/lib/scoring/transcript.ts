import { z } from "zod";
import { zodTextFormat } from "openai/helpers/zod";
import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { withLLMSpan } from "@thorneai/logger";

import type { CoachReport, ScoreDimension } from "@/types/simulations/scoring";
import type { InteractionSceneContent } from "@/types/simulations/tasks";
import { getOpenAIClient } from "@/lib/openai";
import { toInputMessage } from "@/lib/openai/messages";
import { wrapProviderError } from "@/lib/server/provider-errors";

const RESPONSES_MODEL = "gpt-5-nano";

const TranscriptAnalysisSchema = z.object({
  overall_score: z.number().min(0).max(100),
  summary: z.string(),
  scorecard: z
    .array(
      z.object({
        key: z.string(),
        label: z.string(),
        score: z.number().min(0).max(100),
        rationale: z.string().nullable(),
      }),
    )
    .min(1)
    .max(6),
  issues: z
    .array(
      z.object({
        dimension: z.string().nullable(),
        what_happened: z.string().nullable(),
        why_it_matters: z.string().nullable(),
        how_to_fix: z.string().nullable(),
        severity: z.string().nullable(),
      }),
    )
    .max(5)
    .nullable(),
  highlights: z.array(z.string()).max(5).nullable(),
});

const TRANSCRIPT_ANALYSIS_FORMAT = zodTextFormat(
  TranscriptAnalysisSchema,
  "InteractionTranscriptScore",
);

export interface InteractionTranscriptTurn {
  speaker: string;
  text?: string | null;
  turnSequence?: number | null;
  timestamp?: number | null;
  audioUrl?: string | null;
  voiceId?: string | null;
}

export async function analyzeInteractionTranscript(params: {
  transcript: InteractionTranscriptTurn[];
  content: InteractionSceneContent;
  /** Organization id for cost attribution; falls back to "unknown" when absent. */
  organizationId?: string | null;
  /** End-user id for per-user cost attribution; falls back to "system" when absent. */
  userId?: string | null;
  /** Interview session id for CostEvent ledger source attribution. */
  interviewSessionId?: string | null;
}): Promise<{
  overallScore: number;
  summary: string;
  scorecard: ScoreDimension[];
  report: CoachReport;
}> {
  const openai = getOpenAIClient();
  if (!openai) {
    throw new Error("OpenAI API key missing – cannot score transcript.");
  }

  const transcriptText = params.transcript
    .map((turn) => {
      const speaker =
        turn.speaker?.toLowerCase() === "agent"
          ? "AGENT"
          : turn.speaker?.toLowerCase() === "assistant"
            ? "AGENT"
            : "USER";
      const text = (turn.text ?? "").trim();
      if (!text.length) {
        return null;
      }
      return `${speaker}: ${text}`;
    })
    .filter(Boolean)
    .join("\n")
    .slice(-8000);

  if (!transcriptText.trim()) {
    throw new Error("Transcript unavailable for this interaction.");
  }

  const objectivesText = params.content.objectives
    .map(
      (objective) =>
        `- ${objective.id ?? objective.label}: ${objective.label}${
          objective.description ? ` (${objective.description})` : ""
        }`,
    )
    .join("\n");

  const rubricText = (params.content.rubric ?? [])
    .map((item) => `- ${item.key} (weight ${item.weight}): ${item.description}`)
    .join("\n");

  const systemPrompt = `You are an expert role-play assessor. Evaluate the following conversation transcript between a learner and the persona described below. Score objectively, focus on whether the learner met the scenario objectives and rubric. Return the required JSON schema exactly.`;

  const personaSummary = [
    `Persona: ${params.content.persona.name}`,
    params.content.persona.role ? `Role: ${params.content.persona.role}` : null,
    params.content.persona.style
      ? `Style: ${params.content.persona.style}`
      : null,
    params.content.briefing.opening
      ? `Initial focus: ${params.content.briefing.opening}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  const objectivesSection = objectivesText
    ? `Objectives:\n${objectivesText}`
    : "Objectives: (not specified)";

  const rubricSection = rubricText
    ? `Rubric:\n${rubricText}`
    : "Rubric: Use general communication quality if not provided.";

  const prompt = [
    personaSummary,
    params.content.briefing.summary
      ? `Scenario summary: ${params.content.briefing.summary}`
      : null,
    objectivesSection,
    rubricSection,
    "Transcript:",
    transcriptText,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const response = await withLLMSpan(
      {
        system: "openai",
        model: RESPONSES_MODEL,
        operation: "chat",
        tenantId: params.organizationId ?? "unknown",
        userId: params.userId ?? undefined,
        promptTemplate: "scoring.transcript.analyze-interaction",
        sourceModule: SOURCE_MODULES.INTERVIEW_SCORING,
        sourceType: "interview_session",
        sourceId: params.interviewSessionId ?? undefined,
      },
      async () => {
        const r = await openai.responses.parse({
          model: RESPONSES_MODEL,
          input: [
            toInputMessage("system", systemPrompt),
            toInputMessage("user", prompt),
          ],
          text: {
            format: TRANSCRIPT_ANALYSIS_FORMAT,
          },
        });
        return {
          output_parsed: r.output_parsed,
          inputTokens: r.usage?.input_tokens,
          outputTokens: r.usage?.output_tokens,
          finishReason: undefined,
        };
      },
    );

    const parsed = TranscriptAnalysisSchema.safeParse(response.output_parsed);
    if (!parsed.success) {
      throw new Error("Transcript analysis did not return structured data.");
    }

    const scorecard: ScoreDimension[] = parsed.data.scorecard.map((entry) => ({
      key: entry.key,
      label: entry.label,
      score: entry.score,
      rationale: entry.rationale ?? undefined,
    }));

    const report: CoachReport = {
      summary: parsed.data.summary,
      scorecard: scorecard.map((entry) => ({
        name: entry.label,
        score: entry.score,
        rationale: entry.rationale,
      })),
      issues:
        parsed.data.issues?.map((issue) => ({
          dimension: issue.dimension ?? undefined,
          what_happened: issue.what_happened ?? undefined,
          why_it_matters: issue.why_it_matters ?? undefined,
          how_to_fix: issue.how_to_fix ?? undefined,
          severity: issue.severity ?? undefined,
        })) ?? [],
      top_moments:
        parsed.data.highlights?.map((note, index) => ({
          start: index,
          end: index + 1,
          note,
        })) ?? [],
      drills: undefined,
      targets: undefined,
      rewrites: undefined,
    };

    return {
      overallScore: parsed.data.overall_score,
      summary: parsed.data.summary,
      scorecard,
      report,
    };
  } catch (error) {
    throw wrapProviderError(error, {
      service: "OpenAI",
      fallbackMessage: "Failed to analyze the interaction transcript.",
      rateLimitMessage:
        "OpenAI is rate-limited right now. Please retry shortly.",
      authMessage: "OpenAI authentication failed. Please check credentials.",
    });
  }
}

const TurnScoreSchema = z.object({
  score: z.number().min(0).max(100),
  rationale: z.string(),
  focus_objectives: z.array(z.string()).max(3),
  suggestions: z.array(z.string()).max(3),
});

const TURN_SCORE_FORMAT = zodTextFormat(
  TurnScoreSchema,
  "InteractionTurnScore",
);

export async function scoreUserTurnWithContext(params: {
  turn: InteractionTranscriptTurn;
  history: InteractionTranscriptTurn[];
  content: InteractionSceneContent;
  objectiveContext?: {
    completedObjectives?: string[];
    nextObjective?: string | null;
    priorAgentSpeech?: string | null;
    priorAgentTimestamp?: number | null;
    currentUserTimestamp?: number | null;
    wordTimestamps?: Array<{
      text: string;
      punctuatedText: string | null;
      startSec: number;
      endSec: number;
      confidence: number | null;
      speaker: number | string | null;
    }>;
  };
  /** Organization id for cost attribution; falls back to "unknown" when absent. */
  organizationId?: string | null;
  /** End-user id for per-user cost attribution; falls back to "system" when absent. */
  userId?: string | null;
  /** Interview session id for CostEvent ledger source attribution. */
  interviewSessionId?: string | null;
}) {
  const openai = getOpenAIClient();
  if (!openai) {
    throw new Error("OpenAI API key missing – cannot score turn.");
  }
  const text = (params.turn.text ?? "").trim();
  if (!text.length) {
    throw new Error("Turn transcript missing – cannot score.");
  }

  const recentHistory = params.history
    .filter((entry) => {
      const seq = entry.turnSequence ?? 0;
      const currentSeq = params.turn.turnSequence ?? Number.MAX_SAFE_INTEGER;
      return seq <= currentSeq;
    })
    .slice(-12);

  const transcriptText = recentHistory
    .map((entry) => {
      const speaker =
        entry.speaker?.toLowerCase() === "agent" ||
        entry.speaker?.toLowerCase() === "assistant"
          ? "AGENT"
          : "USER";
      const content = (entry.text ?? "").trim();
      if (!content.length) {
        return null;
      }
      return `${speaker}: ${content}`;
    })
    .filter(Boolean)
    .join("\n");

  const objectivesText = params.content.objectives
    .map(
      (objective, index) =>
        `${index + 1}. ${objective.label}${
          objective.description ? ` — ${objective.description}` : ""
        }`,
    )
    .join("\n");

  const rubricText = (params.content.rubric ?? [])
    .map((item) => `${item.key} (${item.weight}): ${item.description}`)
    .join("\n");

  const systemPrompt = `You are a dialogue coach scoring each learner turn in a role-play call.
- Score only the USER's current turn in context of recent dialogue.
- Consider the objectives and rubric. Penalize off-topic or low-skill responses.
- Provide a single numeric score (0-100) and a concise rationale.`;

  const userPrompt = [
    `Persona: ${params.content.persona.name} (${
      params.content.persona.role ?? "role-play"
    })`,
    params.content.briefing.summary
      ? `Scenario summary: ${params.content.briefing.summary}`
      : null,
    params.content.briefing.setting
      ? `Setting: ${params.content.briefing.setting}`
      : null,
    objectivesText ? `Objectives:\n${objectivesText}` : null,
    rubricText
      ? `Rubric:\n${rubricText}`
      : "Rubric: general communication quality.",
    params.objectiveContext?.completedObjectives?.length
      ? `Completed objectives:\n${params.objectiveContext.completedObjectives.map((entry) => `- ${entry}`).join("\n")}`
      : null,
    params.objectiveContext?.nextObjective
      ? `Next objective to satisfy:\n- ${params.objectiveContext.nextObjective}`
      : null,
    params.objectiveContext?.priorAgentSpeech
      ? `Latest agent prompt:\n${params.objectiveContext.priorAgentSpeech}`
      : null,
    params.objectiveContext?.wordTimestamps?.length
      ? `Word-level timing (last user turn):\n${params.objectiveContext.wordTimestamps
          .slice(0, 160)
          .map(
            (word) =>
              `${word.punctuatedText ?? word.text} [${word.startSec.toFixed(2)}-${word.endSec.toFixed(2)}]`,
          )
          .join(", ")}`
      : null,
    "Recent dialogue:",
    transcriptText,
    `Score the last USER turn: "${text}"`,
  ]
    .filter(Boolean)
    .join("\n\n");

  let outputParsed: Awaited<
    ReturnType<typeof openai.responses.parse>
  >["output_parsed"];
  try {
    const wrapped = await withLLMSpan(
      {
        system: "openai",
        model: RESPONSES_MODEL,
        operation: "chat",
        tenantId: params.organizationId ?? "unknown",
        userId: params.userId ?? undefined,
        promptTemplate: "scoring.transcript.score-user-turn",
        sourceModule: SOURCE_MODULES.INTERVIEW_SCORING,
        sourceType: "interview_session",
        sourceId: params.interviewSessionId ?? undefined,
      },
      async () => {
        const r = await openai.responses.parse({
          model: RESPONSES_MODEL,
          input: [
            toInputMessage("system", systemPrompt),
            toInputMessage("user", userPrompt),
          ],
          text: {
            format: TURN_SCORE_FORMAT,
          },
        });
        return {
          output_parsed: r.output_parsed,
          inputTokens: r.usage?.input_tokens,
          outputTokens: r.usage?.output_tokens,
          finishReason: undefined,
        };
      },
    );
    outputParsed = wrapped.output_parsed;
  } catch (error) {
    throw wrapProviderError(error, {
      service: "OpenAI",
      fallbackMessage: "Failed to score the interaction turn.",
      rateLimitMessage:
        "OpenAI is rate-limited right now. Please retry shortly.",
      authMessage: "OpenAI authentication failed. Please check credentials.",
    });
  }

  const parsed = TurnScoreSchema.safeParse(outputParsed);
  if (!parsed.success) {
    throw new Error("Turn analysis did not return structured data.");
  }

  return {
    score: parsed.data.score,
    rationale: parsed.data.rationale,
    focusObjectives: parsed.data.focus_objectives ?? [],
    suggestions: parsed.data.suggestions ?? [],
  };
}
