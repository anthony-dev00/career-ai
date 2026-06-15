import { z } from "zod";
import { zodTextFormat } from "openai/helpers/zod";
import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { withLLMSpan } from "@thorneai/logger";

import { logger } from "@/lib/logger";
import type { InteractionSceneContent } from "@/types/simulations/tasks";
import { getOpenAIClient } from "@/lib/openai";
import { toInputMessage, toInputMessages } from "@/lib/openai/messages";
import { wrapProviderError } from "@/lib/server/provider-errors";

const HINTS_MODEL =
  process.env.OPENAI_HINTS_MODEL ??
  process.env.OPENAI_FAST_MODEL ??
  "gpt-5-nano";

const InteractionHintSchema = z.object({
  focus_objective_id: z.string().nullable(),
  hints: z.array(z.string().min(1)).min(2).max(3),
});

const INTERACTION_HINT_FORMAT = zodTextFormat(
  InteractionHintSchema,
  "InteractionHints",
);

export interface HintObjectiveDescriptor {
  key: string;
  label: string;
  description?: string | null;
  completionSignal?: string | null;
  status: "pending" | "in_progress" | "completed";
  order: number;
}

interface GenerateInteractionHintsParams {
  content: InteractionSceneContent;
  descriptionContext?: string | null;
  objectives: HintObjectiveDescriptor[];
  history: Array<{ role: "user" | "assistant"; content: string }>;
  remainingTurns: number;
  /** Organization id for cost attribution; falls back to "unknown" when absent. */
  organizationId?: string | null;
  /** End-user id for per-user cost attribution; falls back to "system" when absent. */
  userId?: string | null;
  /** Simulation session id for CostEvent ledger source attribution. */
  simulationSessionId?: string | null;
}

export interface GeneratedInteractionHints {
  focusObjectiveId: string | null;
  items: string[];
}

const MIN_HINTS = 2;
const MAX_HINTS = 3;
const MAX_HINT_WORDS = 16;

const limitWords = (text: string, maxWords: number) => {
  const words = text.split(" ").filter(Boolean);
  if (words.length <= maxWords) {
    return text;
  }
  return words.slice(0, maxWords).join(" ");
};

const HINT_SYSTEM_PROMPT = `You are a silent strategy coach for a role-play tutoring session.

- Study the objective list and conversation history to understand what the learner still has to complete.
- Focus on the earliest objective that is not completed.
- Provide 2-3 short hints. Each hint is a single sentence, 8-16 words.
- Hints must be concise markdown (use **bold** or \`inline code\` when helpful).
- Make the answer obvious by paraphrasing the key content, but do not write the exact final sentence.
- Avoid filler, avoid repeating the question verbatim, and never use bullets or numbering inside each hint.
- Every hint must be self-contained and reference the objective by its learner-facing label or plain-language description.
- Output JSON that matches the InteractionHints schema exactly.`;

function buildHintPrompt(
  content: InteractionSceneContent,
  descriptionContext: string | null | undefined,
  objectives: HintObjectiveDescriptor[],
  remainingTurns: number,
) {
  const personaDetails = [
    `Persona: ${content.persona.name}`,
    content.persona.role ? `Role: ${content.persona.role}` : null,
    content.persona.style ? `Style: ${content.persona.style}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const scenarioDetails = [
    content.briefing.opening
      ? `Immediate concern: ${content.briefing.opening.trim()}`
      : null,
    content.briefing.summary
      ? `Background summary: ${content.briefing.summary.trim()}`
      : null,
    content.briefing.setting
      ? `Setting: ${content.briefing.setting.trim()}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  const descriptionBlock = descriptionContext?.trim()
    ? `Description context:\n${descriptionContext.trim()}`
    : null;

  const objectiveLines = objectives
    .map((objective) => {
      const descriptor = [
        `key=${objective.key}`,
        `status=${objective.status}`,
        objective.description
          ? `details=${objective.description.replace(/\s+/g, " ").trim()}`
          : null,
        objective.completionSignal
          ? `completion="${objective.completionSignal.replace(/\s+/g, " ").trim()}"`
          : null,
      ]
        .filter(Boolean)
        .join(" | ");
      return `${objective.order}. ${objective.label} (${descriptor})`;
    })
    .join("\n");

  return [
    personaDetails,
    scenarioDetails ? `Scenario:\n${scenarioDetails}` : null,
    descriptionBlock,
    `Objectives (use the provided key when referencing focus_objective_id):\n${objectiveLines}`,
    `Remaining learner turns: ${remainingTurns}`,
    "Produce hints for the learner's very next spoken response.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function generateInteractionHints({
  content,
  descriptionContext,
  objectives,
  history,
  remainingTurns,
  organizationId,
  userId,
  simulationSessionId,
}: GenerateInteractionHintsParams): Promise<GeneratedInteractionHints> {
  const fallbackResult: GeneratedInteractionHints = {
    focusObjectiveId: null,
    items: [],
  };

  if (!objectives.length) {
    return fallbackResult;
  }

  const prompt = buildHintPrompt(
    content,
    descriptionContext,
    objectives,
    remainingTurns,
  );

  const openai = getOpenAIClient();
  if (!openai) {
    throw new Error("OpenAI API key missing – cannot generate hints.");
  }

  let outputParsed: Awaited<
    ReturnType<typeof openai.responses.parse>
  >["output_parsed"];
  try {
    const wrapped = await withLLMSpan(
      {
        system: "openai",
        model: HINTS_MODEL,
        operation: "chat",
        tenantId: organizationId ?? "unknown",
        userId: userId ?? undefined,
        promptTemplate: "simulation.interaction-hints",
        sourceModule: SOURCE_MODULES.WORK_SIM_SCENE_INTERACTION_HINTS,
        sourceType: "simulation_session",
        sourceId: simulationSessionId ?? undefined,
      },
      async () => {
        const r = await openai.responses.parse({
          model: HINTS_MODEL,
          input: [
            toInputMessage("system", `${HINT_SYSTEM_PROMPT}\n\n${prompt}`),
            ...toInputMessages(history),
            toInputMessage(
              "user",
              "Given the context above, return the InteractionHints object now.",
            ),
          ],
          text: {
            format: INTERACTION_HINT_FORMAT,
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
      fallbackMessage: "Failed to generate interaction hints.",
      rateLimitMessage:
        "OpenAI is rate-limited right now. Please retry shortly.",
      authMessage: "OpenAI authentication failed. Please check credentials.",
    });
  }

  try {
    const parsed = outputParsed;
    if (!parsed) {
      throw new Error("OpenAI did not return structured hint data.");
    }

    const validated = InteractionHintSchema.parse(parsed);
    const cleaned = (validated.hints ?? [])
      .map((entry) => entry.replace(/\s+/g, " ").trim())
      .filter((entry) => entry.length > 0)
      .map((entry) => limitWords(entry, MAX_HINT_WORDS));

    const focusObjective =
      objectives.find((entry) => entry.status !== "completed") ?? objectives[0];
    const fallbackLabel = focusObjective?.label ?? "the objective";
    const fallbackHints = [
      `Say how you would handle **${fallbackLabel}** using the description details.`,
      `Briefly explain the key step tied to **${fallbackLabel}**.`,
    ];

    const items: string[] = cleaned.slice(0, MAX_HINTS);
    for (const fallback of fallbackHints) {
      if (items.length >= MIN_HINTS) {
        break;
      }
      if (!items.includes(fallback)) {
        items.push(fallback);
      }
    }
    while (items.length < MIN_HINTS) {
      items.push(`Summarize the key detail for **${fallbackLabel}** clearly.`);
    }

    return {
      focusObjectiveId: validated.focus_objective_id ?? null,
      items,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown hint parsing error.";
    logger.warn({ error: message }, "[generateInteractionHints] Hint generation failed, returning no hints");
    return fallbackResult;
  }
}
