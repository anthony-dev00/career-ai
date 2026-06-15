'use server';

import { z } from "zod";
import { zodTextFormat } from "openai/helpers/zod";
import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { withLLMSpan } from "@thorneai/logger";

import { embedText } from "@/lib/embed";
import { getOpenAIClient } from "@/lib/openai";
import { getInteractionAgentIndex } from "@/lib/pinecone";
import { toInputMessage } from "@/lib/openai/messages";
import { wrapProviderError } from "@/lib/server/provider-errors";

const RESPONSES_MODEL =
  process.env.OPENAI_RESPONSES_MODEL ??
  process.env.OPENAI_MODEL ??
  "gpt-5-mini";

export interface RoleContextSource {
  id: string;
  personaName?: string;
  cluster?: string;
  role?: string;
  score?: number;
}

interface GenerateRoleContextOptions {
  cluster?: string | null;
  role?: string | null;
  topK?: number;
  /** Organization id for cost attribution; falls back to "unknown" when absent. */
  organizationId?: string | null;
  /** End-user id for per-user cost attribution; falls back to "system" when absent. */
  userId?: string | null;
}

async function fetchRoleContextSources(options: GenerateRoleContextOptions) {
  const queryText = [
    `Cluster: ${options.cluster ?? "unspecified"}`,
    `Role: ${options.role ?? "unspecified"}`,
    "Question: what qualities and features define this cluster and role?",
    "How should learners behave, how does the team operate, and what does the job environment feel like?",
    "Respond as if you are gathering references for a full-page briefing.",
  ].join("\n");

  const vector = await embedText(queryText);
  const interactionAgentIndex = getInteractionAgentIndex();
  const filter: Record<string, string> = {};
  if (options.cluster) {
    filter.cluster = options.cluster;
  }
  if (options.role) {
    filter.role = options.role;
  }

  const response = await interactionAgentIndex.query({
    vector,
    topK: options.topK ?? 6,
    includeMetadata: true,
    ...(Object.keys(filter).length ? { filter } : {}),
  });

  return (response.matches ?? []).map((match) => ({
    id: match.id,
    personaName: (match.metadata?.personaName as string) ?? undefined,
    cluster: (match.metadata?.cluster as string) ?? undefined,
    role: (match.metadata?.role as string) ?? undefined,
    score: match.score,
  }));
}

const RoleContextSummarySchema = z.object({
  summary: z.string().min(20),
});

const ROLE_CONTEXT_FORMAT = zodTextFormat(
  RoleContextSummarySchema,
  "RoleContextSummary",
);

export async function generateRoleContextPage(options: GenerateRoleContextOptions) {
  const openai = getOpenAIClient();
  if (!openai) {
    throw new Error("OpenAI API key missing – cannot generate role context.");
  }

  const sources = await fetchRoleContextSources(options);

  const contextBlock = sources
    .map(
      (source, index) =>
        `Source ${index + 1} [score=${source.score?.toFixed(2) ?? "n/a"}]:
Persona: ${source.personaName ?? "n/a"}
Cluster: ${source.cluster ?? "n/a"}
Role: ${source.role ?? "n/a"}
`,
    )
    .join("\n");

  const systemPrompt = [
    "You are a workplace RAG analyst.",
    "Using the provided snippets, craft a full page that explains:",
    "- The qualities and features we expect for the cluster and job.",
    "- How the learner should behave with people and tools.",
    "- What the job environment feels like in detail.",
    "Use headings and short paragraphs so the simulation composer can paste it directly into a planning doc.",
  ].join("\n");

  const userPrompt = [
    `Cluster focus: ${options.cluster ?? "unspecified"}`,
    `Role focus: ${options.role ?? "unspecified"}`,
    contextBlock || "No prior snippets available—rely on best practices for entry-level professionalism.",
  ].join("\n\n");

  let outputParsed: Awaited<
    ReturnType<typeof openai.responses.parse>
  >["output_parsed"];
  try {
    const wrapped = await withLLMSpan(
      {
        system: "openai",
        model: RESPONSES_MODEL,
        operation: "chat",
        tenantId: options.organizationId ?? "unknown",
        userId: options.userId ?? undefined,
        promptTemplate: "simulation.role-context",
        sourceModule: SOURCE_MODULES.WORK_SIM_SCENE_INTERACTION_CONTEXT,
      },
      async () => {
        const r = await openai.responses.parse({
          model: RESPONSES_MODEL,
          input: [
            toInputMessage("system", systemPrompt),
            toInputMessage("user", userPrompt),
          ],
          text: {
            format: ROLE_CONTEXT_FORMAT,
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
      fallbackMessage: "Failed to generate role context.",
      rateLimitMessage: "OpenAI is rate-limited right now. Please retry shortly.",
      authMessage: "OpenAI authentication failed. Please check credentials.",
    });
  }

  if (!outputParsed) {
    throw new Error("Role context generation did not return structured data.");
  }

  return {
    summary: RoleContextSummarySchema.parse(outputParsed).summary,
    sources,
  };
}
