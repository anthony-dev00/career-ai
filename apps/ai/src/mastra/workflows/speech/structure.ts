import { withLLMSpan } from "@thorneai/logger";
import { SOURCE_MODULES } from "@thorneai/cost-sink";

import { speechStructureAgent } from "../../agents/speech";
import { structureResponseSchema, type StructureResponse, type FeaturesPayload } from "./schemas";
import { formatWordChunks } from "./prompt-utils";

function formatLongPauses(
  longPauses: FeaturesPayload["long_pauses"],
  limit = 30,
): string {
  if (!longPauses.length) return "No long pauses detected.";
  const lines = longPauses
    .slice(0, limit)
    .map((lp) => `${lp.start.toFixed(2)}-${lp.end.toFixed(2)}s gap (${lp.gap.toFixed(2)}s)`);
  if (longPauses.length > limit) {
    lines.push(`...${longPauses.length - limit} additional pauses not shown`);
  }
  return lines.join("\n");
}

export async function runStructure(
  transcriptText: string,
  words: Array<{ word: string; start: number; end: number; confidence?: number }>,
  longPauses: FeaturesPayload["long_pauses"],
): Promise<StructureResponse> {
  const userMessage = `
Goal: derive structure insights and filler detection. Respond with JSON matching StructureResponse.

Transcript (full text):
${transcriptText}

Word timings (grouped, capped at 4k words):
${formatWordChunks(words)}

Long pauses (>=1.5s):
${formatLongPauses(longPauses)}

Expectations:
- Identify opening strength, transitions with timestamps, and ending strength.
- Summarize overall structure in 1 paragraph.
- Detect filler occurrences (um/uh/like/you know/so/well/actually/basically) with start/end and confidence; cluster bursts.
- Be terse, concrete, and timestamp-specific. JSON only.
`;

  const result = await withLLMSpan(
    {
      system: "openai",
      model: process.env.SPEECH_AGENT_MODEL ?? "gpt-5-mini",
      operation: "chat",
      sourceModule: SOURCE_MODULES.SPEECH_STRUCTURE,
      sourceType: "speech_coach_session",
    },
    async () => {
      const r = await speechStructureAgent.generate(userMessage, {
        structuredOutput: {
          schema: structureResponseSchema,
          instructions: "Return only valid JSON that matches the schema exactly.",
        },
      } as never);
      const usage = (r as unknown as { totalUsage?: { inputTokens?: number; outputTokens?: number }; usage?: { inputTokens?: number; outputTokens?: number } }).totalUsage
        ?? (r as unknown as { usage?: { inputTokens?: number; outputTokens?: number } }).usage;
      const modelId = (r as unknown as { response?: { modelId?: string } }).response?.modelId;
      return {
        ...r,
        inputTokens: usage?.inputTokens,
        outputTokens: usage?.outputTokens,
        model: modelId?.replace(/^[^/]+\//, ""),
      };
    },
  );

  if (result.error || !result.object) {
    throw result.error ?? new Error("Speech structure generation failed.");
  }

  const parsed = structureResponseSchema.parse(result.object);
  return {
    structure: {
      ...parsed.structure,
      transitions: parsed.structure.transitions ?? [],
    },
    fillers: {
      ...parsed.fillers,
      occurrences: parsed.fillers.occurrences ?? [],
      bursts: parsed.fillers.bursts ?? [],
    },
  } satisfies StructureResponse;
}
