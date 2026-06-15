import { z } from "zod";
import { zodTextFormat } from "openai/helpers/zod";

import { embedText } from "../integrations/embed";
import { getOpenAIClient } from "../integrations/openai";
import { toInputMessage } from "../integrations/openai-messages";
import { getInteractionAgentIndex } from "../integrations/pinecone";
import { wrapProviderError } from "../integrations/provider-errors";

const RESPONSES_MODEL =
  process.env.OPENAI_RESPONSES_MODEL ??
  process.env.OPENAI_MODEL ??
  "gpt-5-mini";
const ROLE_CONTEXT_CACHE_TTL_MS = 15 * 60 * 1000;

interface GenerateRoleContextOptions {
  cluster?: string | null;
  role?: string | null;
  topK?: number;
}

type RoleContextSummaryResult = {
  summary: string;
  sources: Array<{
    id: string;
    personaName?: string;
    cluster?: string;
    role?: string;
    score?: number;
  }>;
};

type RoleContextCacheEntry = {
  value: RoleContextSummaryResult;
  cachedAt: number;
};

const roleContextCache = new Map<string, RoleContextCacheEntry>();
const inFlightRoleContexts = new Map<string, Promise<RoleContextSummaryResult>>();

function getRoleContextCacheKey(options: GenerateRoleContextOptions) {
  return JSON.stringify({
    cluster: options.cluster ?? null,
    role: options.role ?? null,
    topK: options.topK ?? 6,
  });
}

function readRoleContextCache(key: string) {
  const entry = roleContextCache.get(key);
  if (!entry) {
    return null;
  }

  if (Date.now() - entry.cachedAt > ROLE_CONTEXT_CACHE_TTL_MS) {
    roleContextCache.delete(key);
    return null;
  }

  return entry.value;
}

function writeRoleContextCache(key: string, value: RoleContextSummaryResult) {
  roleContextCache.set(key, {
    value,
    cachedAt: Date.now(),
  });
}

async function fetchRoleContextSources(options: GenerateRoleContextOptions) {
  const queryText = [
    `Cluster: ${options.cluster ?? "unspecified"}`,
    `Role: ${options.role ?? "unspecified"}`,
    "Question: what qualities and features define this cluster and role?",
    "How should learners behave, how does the team operate, and what duties, decisions, and communication patterns define the job?",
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
  summary: z.string(),
});

const ROLE_CONTEXT_FORMAT = zodTextFormat(
  RoleContextSummarySchema,
  "RoleContextSummary",
);

export async function generateRoleContextPage(options: GenerateRoleContextOptions) {
  const cacheKey = getRoleContextCacheKey(options);
  const cached = readRoleContextCache(cacheKey);
  if (cached) {
    return cached;
  }

  const inFlight = inFlightRoleContexts.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const generationPromise = (async () => {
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
    "- How the learner should behave with people, tools, and process steps.",
    "- What a typical day looks like: duties, decisions, handoffs, and workflow rhythm.",
    "Use headings and short paragraphs so the simulation composer can paste it directly into a planning doc.",
  ].join("\n");

  const userPrompt = [
    `Cluster focus: ${options.cluster ?? "unspecified"}`,
    `Role focus: ${options.role ?? "unspecified"}`,
    contextBlock ||
      "No prior snippets available—rely on best practices for entry-level professionalism.",
  ].join("\n\n");

  let response: Awaited<ReturnType<typeof openai.responses.parse>>;
  try {
    response = await openai.responses.parse({
      model: RESPONSES_MODEL,
      input: [
        toInputMessage("system", systemPrompt),
        toInputMessage("user", userPrompt),
      ],
      reasoning: {
        effort: "minimal",
        summary: "concise",
      },
      text: {
        verbosity: "low",
        format: ROLE_CONTEXT_FORMAT,
      },
      store: false,
    });
  } catch (error) {
    throw wrapProviderError(error, {
      service: "OpenAI",
      fallbackMessage: "Failed to generate role context.",
      rateLimitMessage: "OpenAI is rate-limited right now. Please retry shortly.",
      authMessage: "OpenAI authentication failed. Please check credentials.",
    });
  }

  const parsed = response.output_parsed;
  if (!parsed) {
    throw new Error("Role context generation did not return structured data.");
  }

  const parsedSummary = RoleContextSummarySchema.parse(parsed).summary.trim();
  const fallbackSummary = [
    `${options.cluster ?? "This cluster"} includes real workflow steps, clear communication, and accurate decisions.`,
    `${options.role ?? "This role"} should follow the established process, keep the next step clear, and use calm professional language.`,
  ].join(" ");

  const result: RoleContextSummaryResult = {
    summary: parsedSummary.length ? parsedSummary : fallbackSummary,
    sources,
  };

  writeRoleContextCache(cacheKey, result);
  return result;
  })();

  inFlightRoleContexts.set(cacheKey, generationPromise);
  try {
    return await generationPromise;
  } finally {
    inFlightRoleContexts.delete(cacheKey);
  }
}
