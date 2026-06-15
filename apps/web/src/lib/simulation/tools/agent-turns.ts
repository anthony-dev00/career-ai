import { z } from "zod";
import { zodTextFormat } from "openai/helpers/zod";
import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { withLLMSpan } from "@thorneai/logger";

import type { InteractionSceneContent } from "@/types/simulations/tasks";
import { getOpenAIClient } from "@/lib/openai";
import { toInputMessage, toInputMessages } from "@/lib/openai/messages";
import { wrapProviderError } from "@/lib/server/provider-errors";

const RESPONSES_MODEL = process.env.OPENAI_FAST_MODEL ?? "gpt-5-nano";

const InteractionTurnSchema = z.object({
  agent_reply: z.string().min(1),
  checkpoint_updates: z
    .array(
      z.object({
        objective_id: z.string(),
        status: z.enum(["pending", "in_progress", "completed"]),
      }),
    )
    .nullable(),
  rubric_scores: z
    .array(
      z.object({
        rubric_key: z.string(),
        score: z.number().min(0).max(10),
        rationale: z.string().nullable(),
      }),
    )
    .nullable(),
  completion: z
    .object({
      done: z.boolean(),
      reason: z.string().nullable(),
      summary: z.string().nullable(),
      score: z.number().nullable(),
      rubric: z
        .array(
          z.object({
            rubric_key: z.string(),
            score: z.number().min(0).max(10),
            rationale: z.string().nullable(),
          }),
        )
        .nullable(),
    })
    .nullable(),
});

export type ParsedInteractionTurn = z.infer<typeof InteractionTurnSchema>;

const INTERACTION_TEXT_FORMAT = zodTextFormat(
  InteractionTurnSchema,
  "InteractionTurn",
);

const InteractionGreetingSchema = z.object({
  agent_reply: z.string().min(1),
});

const INTERACTION_GREETING_FORMAT = zodTextFormat(
  InteractionGreetingSchema,
  "InteractionGreeting",
);

interface GenerateAgentTurnParams {
  content: InteractionSceneContent;
  descriptionContext?: string | null;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  transcript: string;
  remainingTurns: number;
  /** Organization id for cost attribution; falls back to "unknown" when absent. */
  organizationId?: string | null;
  /** End-user id for per-user cost attribution; falls back to "system" when absent. */
  userId?: string | null;
  /** Simulation session id for CostEvent ledger source attribution. */
  simulationSessionId?: string | null;
}

const SYSTEM_PROMPT = `You are role-playing as the persona described below during a coaching call with a learner.
- Speak in first person as that persona and refer to the learner as "you" (never call them by the persona's name).
- Surface the persona's current concern from the scenario when opening and throughout the conversation.
- Be easy-going, calm, and conversational (supportive, not interrogative).
- Stay anchored to the scenario briefing and gently guide the learner to complete each objective.
- Keep language simple, sentence length short (max 2 sentences), avoid idioms, and pause for confirmation.
- Make the interaction feel like natural dialogue: briefly acknowledge what the learner said, then ask one clear next question.
- If Description context is provided, treat it as the source of truth and ask easy questions that are directly answerable from that text (or explicit scenario details/objectives).
- Prefer obvious, literal details first. Do not ask trick questions, inference-heavy questions, or guessing-game questions.
- If the learner seems unsure, simplify the question immediately and point to the relevant detail in plain language.
- Output must always be plain text. Never use Markdown, code blocks, emojis, bullet lists, numbered lists, or any formatting characters such as *, _, ~, \`, or []().
- Keep coaching replies pure persona speech—let the hint overlay supply exact wording. Focus on one unresolved objective at a time and move to the next only after it is settled.
- Keep the most important unresolved objective in mind, but avoid repeating the same reminder every turn. Use natural follow-ups instead.
- In natural speech, refer to objectives by their learner-facing labels or plain-language descriptions—never mention the raw objective IDs (e.g., strings like cmhuyj2k…); reserve IDs strictly for structured fields such as checkpoint_updates and completion summaries.
- Do not invent new objectives, policies, or tools. Only reference what is provided.
- Never contradict established facts, never hallucinate tools or policies.
- When objectives are completed, craft a warm closing message and report completion.
- Always reference objective IDs exactly as provided when emitting checkpoint updates or completion summaries.
- Always include every schema field. Use null when a field would otherwise be omitted.
- Treat the remaining turn budget seriously: if Remaining turns <= 1 or 0, you must resolve the conversation, mark all unmet objectives with guidance for how the learner can follow up, and set completion.done = true with a succinct summary that references the final state.
- If the learner or agent indicates the session should wrap, gracefully close and emit completion.`;

function buildPrompt(
  content: InteractionSceneContent,
  descriptionContext?: string | null,
) {
  const objectives = content.objectives
    .map(
      (objective) =>
        `- ${objective.id ?? objective.label}: ${objective.label}${
          objective.description ? ` (${objective.description})` : ""
        }`,
    )
    .join("\n");

  const rubric =
    content.rubric?.length
      ? content.rubric
          .map((item) => `- ${item.key}: weight ${item.weight}`)
          .join("\n")
      : null;

  const scenario = [
    content.briefing.opening?.trim() ? content.briefing.opening.trim() : null,
    content.briefing.summary?.trim()
      ? `Summary: ${content.briefing.summary.trim()}`
      : null,
    content.briefing.setting?.trim()
      ? `Setting: ${content.briefing.setting.trim()}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  const descriptionBlock = descriptionContext?.trim()
    ? `Description context (source of truth):\n${descriptionContext.trim()}`
    : null;

  return [
    `Persona: ${content.persona.name}`,
    `Role: ${content.persona.role ?? "N/A"}`,
    `Style: ${content.persona.style ?? "neutral supportive"}`,
    scenario ? `Scenario:\n${scenario}` : null,
    descriptionBlock,
    `Objectives:\n${objectives}`,
    rubric ? `Rubric:\n${rubric}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function generateAgentTurn({
  content,
  descriptionContext,
  history,
  transcript,
  remainingTurns,
  organizationId,
  userId,
  simulationSessionId,
}: GenerateAgentTurnParams): Promise<ParsedInteractionTurn> {
  const prompt = buildPrompt(content, descriptionContext);
  const openai = getOpenAIClient();
  if (!openai) {
    throw new Error("OpenAI API key missing – cannot generate agent response.");
  }

  let outputParsed: Awaited<
    ReturnType<typeof openai.responses.parse>
  >["output_parsed"];
  try {
    const wrapped = await withLLMSpan(
      {
        system: "openai",
        model: RESPONSES_MODEL,
        operation: "chat",
        tenantId: organizationId ?? "unknown",
        userId: userId ?? undefined,
        promptTemplate: "simulation.agent-turn.reply",
        sourceModule: SOURCE_MODULES.WORK_SIM_SCENE_INTERACTION_LLM,
        sourceType: "simulation_session",
        sourceId: simulationSessionId ?? undefined,
      },
      async () => {
        const r = await openai.responses.parse({
          model: RESPONSES_MODEL,
          input: [
            toInputMessage(
              "system",
              `${SYSTEM_PROMPT}\n\n${prompt}\n\nRemaining turns: ${remainingTurns}`,
            ),
            ...toInputMessages(history),
            toInputMessage("user", transcript),
          ],
          text: {
            format: INTERACTION_TEXT_FORMAT,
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
      fallbackMessage: "Failed to generate the next agent response.",
      rateLimitMessage: "OpenAI is rate-limited right now. Please retry shortly.",
      authMessage: "OpenAI authentication failed. Please check credentials.",
    });
  }

  if (!outputParsed) {
    throw new Error("OpenAI did not return a parsed interaction turn.");
  }
  return InteractionTurnSchema.parse(outputParsed);
}

interface GenerateAgentGreetingParams {
  content: InteractionSceneContent;
  descriptionContext?: string | null;
  /** Organization id for cost attribution; falls back to "unknown" when absent. */
  organizationId?: string | null;
  /** End-user id for per-user cost attribution; falls back to "system" when absent. */
  userId?: string | null;
  /** Simulation session id for CostEvent ledger source attribution. */
  simulationSessionId?: string | null;
}

export async function generateAgentGreeting({
  content,
  descriptionContext,
  organizationId,
  userId,
  simulationSessionId,
}: GenerateAgentGreetingParams): Promise<string> {
  const prompt = buildPrompt(content, descriptionContext);
  const openai = getOpenAIClient();
  if (!openai) {
    throw new Error("OpenAI API key missing – cannot generate greeting.");
  }
  const briefingOpening = content.briefing.opening;
  const briefingSummary = content.briefing.summary;
  const setting = content.briefing.setting;

  const systemContent = `${SYSTEM_PROMPT}\n\n${prompt}\n\nYou are initiating the very first turn as ${content.persona.name}. Briefly share the persona's concern and invite the learner to respond. Keep it warm, grounded, easy-going, and no longer than two short sentences. Make it sound like the start of a real dialogue, not a quiz prompt.`;
  const briefingDetails = [
    briefingOpening ? `Immediate concern: ${briefingOpening}` : null,
    briefingSummary ? `Background summary: ${briefingSummary}` : null,
    setting ? `Environment: ${setting}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  let outputParsed: Awaited<
    ReturnType<typeof openai.responses.parse>
  >["output_parsed"];
  try {
    const wrapped = await withLLMSpan(
      {
        system: "openai",
        model: RESPONSES_MODEL,
        operation: "chat",
        tenantId: organizationId ?? "unknown",
        userId: userId ?? undefined,
        promptTemplate: "simulation.agent-turn.greeting",
        sourceModule: SOURCE_MODULES.WORK_SIM_SCENE_INTERACTION_LLM,
        sourceType: "simulation_session",
        sourceId: simulationSessionId ?? undefined,
      },
      async () => {
        const r = await openai.responses.parse({
          model: RESPONSES_MODEL,
          input: [
            toInputMessage("system", systemContent),
            toInputMessage(
              "user",
              briefingDetails
                ? `Use the following briefing details to kick off the call:\n${briefingDetails}`
                : "Kick off the call now.",
            ),
          ],
          text: {
            format: INTERACTION_GREETING_FORMAT,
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
      fallbackMessage: "Failed to generate the agent greeting.",
      rateLimitMessage: "OpenAI is rate-limited right now. Please retry shortly.",
      authMessage: "OpenAI authentication failed. Please check credentials.",
    });
  }

  if (!outputParsed) {
    throw new Error("OpenAI did not return an initial agent greeting.");
  }
  const validated = InteractionGreetingSchema.parse(outputParsed);
  return validated.agent_reply;
}

const InteractionHistorySummarySchema = z.object({
  summary: z.string().min(1),
});

const HISTORY_SUMMARY_FORMAT = zodTextFormat(
  InteractionHistorySummarySchema,
  "InteractionHistorySummary",
);

interface SummarizeHistoryParams {
  content: InteractionSceneContent;
  descriptionContext?: string | null;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  existingSummary?: string | null;
  /** Organization id for cost attribution; falls back to "unknown" when absent. */
  organizationId?: string | null;
  /** End-user id for per-user cost attribution; falls back to "system" when absent. */
  userId?: string | null;
  /** Simulation session id for CostEvent ledger source attribution. */
  simulationSessionId?: string | null;
}

export async function summarizeInteractionHistory({
  content,
  descriptionContext,
  history,
  existingSummary,
  organizationId,
  userId,
  simulationSessionId,
}: SummarizeHistoryParams): Promise<string> {
  const openai = getOpenAIClient();
  if (!openai) {
    throw new Error("OpenAI API key missing – cannot summarize history.");
  }

  const transcript = history
    .map((turn) => `${turn.role === "assistant" ? "AGENT" : "LEARNER"}: ${turn.content}`)
    .join("\n")
    .slice(-8000);

  const objectivesText = content.objectives
    .map(
      (objective) =>
        `- ${objective.id ?? objective.label}: ${objective.label}${
          objective.description ? ` (${objective.description})` : ""
        }`,
    )
    .join("\n");

  const systemContent = [
    "Summarize the earlier portion of this coaching conversation for another AI agent.",
    "Highlight which objectives are completed, in-progress, or still untouched.",
    "Capture the learner's tone, key facts already established, and any promises or follow-ups referenced.",
    "Keep the summary under 180 words and avoid Markdown.",
    existingSummary ? "Incorporate prior summary details when relevant." : null,
  ]
    .filter(Boolean)
    .join("\n");

  const prompt = [
    content.briefing.opening
      ? `Scenario focus: ${content.briefing.opening}`
      : null,
    descriptionContext?.trim()
      ? `Description context:\n${descriptionContext.trim()}`
      : null,
    `Objectives:\n${objectivesText}`,
    existingSummary ? `Existing summary:\n${existingSummary}` : null,
    "Transcript excerpt:",
    transcript,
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
        tenantId: organizationId ?? "unknown",
        userId: userId ?? undefined,
        promptTemplate: "simulation.agent-turn.summarize-history",
        sourceModule: SOURCE_MODULES.WORK_SIM_SCENE_INTERACTION_LLM,
        sourceType: "simulation_session",
        sourceId: simulationSessionId ?? undefined,
      },
      async () => {
        const r = await openai.responses.parse({
          model: RESPONSES_MODEL,
          input: [
            toInputMessage("system", systemContent),
            toInputMessage("user", prompt),
          ],
          text: {
            format: HISTORY_SUMMARY_FORMAT,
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
      fallbackMessage: "Failed to summarize the interaction history.",
      rateLimitMessage: "OpenAI is rate-limited right now. Please retry shortly.",
      authMessage: "OpenAI authentication failed. Please check credentials.",
    });
  }

  if (!outputParsed) {
    throw new Error("History summarization did not return structured data.");
  }
  return InteractionHistorySummarySchema.parse(outputParsed).summary;
}
