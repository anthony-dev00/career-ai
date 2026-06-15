import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { withLLMSpan } from "@thorneai/logger";

import { getCache, setCache } from "@/lib/cache";
import { getOpenAIClient } from "@/lib/openai";
import { wrapProviderError } from "@/lib/server/provider-errors";

const DEFAULT_EMBED_MODEL =
  process.env.OPENAI_EMBED_MODEL ?? "text-embedding-3-large";

const parsedDefaultDimensions = Number(
  process.env.OPENAI_EMBED_DIMENSIONS ?? "",
);
const DEFAULT_EMBED_DIMENSIONS =
  Number.isInteger(parsedDefaultDimensions) && parsedDefaultDimensions > 0
    ? parsedDefaultDimensions
    : 1024;

type EmbedTextOptions = {
  dimensions?: number;
  model?: string;
  /**
   * Organization id for cost attribution. Threaded into the OTel span tag
   * `gen_ai.tenant.id` so the LLMCostSpanProcessor can break costs down per
   * customer. Pass null/undefined when calling from a context without an org
   * (background scripts, RAG seed jobs); the wrap site falls back to "unknown".
   */
  organizationId?: string | null;
  /**
   * End-user id for per-user cost attribution. Pass null/undefined for system
   * (batch / background) calls; the cost processor records those under
   * user_id="system".
   */
  userId?: string | null;
};

/**
 * Cached embedding generator.
 * Avoids recomputing the same vector twice for identical text.
 */
export async function embedText(
  text: string,
  options: EmbedTextOptions = {},
): Promise<number[]> {
  const openai = getOpenAIClient();
  if (!openai) {
    throw new Error("OpenAI API key missing – cannot generate embeddings.");
  }

  const { dimensions, model } = options;
  const cleaned = text.trim().toLowerCase();

  const targetDimensions =
    typeof dimensions === "number"
      ? dimensions
      : DEFAULT_EMBED_DIMENSIONS > 0
        ? DEFAULT_EMBED_DIMENSIONS
        : undefined;

  const cacheKey = `embed:${cleaned}:${targetDimensions ?? "full"}:${
    model ?? "default"
  }`;

  const cached = await getCache<number[]>(cacheKey);
  if (cached) return cached;

  const embedModel = model ?? DEFAULT_EMBED_MODEL;
  let vectorData: Awaited<
    ReturnType<typeof openai.embeddings.create>
  >["data"];
  try {
    const wrapped = await withLLMSpan(
      {
        system: "openai",
        model: embedModel,
        operation: "embeddings",
        tenantId: options.organizationId ?? "unknown",
        userId: options.userId ?? undefined,
        promptTemplate: "embed.text",
        sourceModule: SOURCE_MODULES.EMBEDDING_CURRICULUM_SEARCH,
      },
      async () => {
        const r = await openai.embeddings.create({
          model: embedModel,
          input: cleaned,
          ...(targetDimensions ? { dimensions: targetDimensions } : {}),
        });
        return {
          data: r.data,
          inputTokens: r.usage?.prompt_tokens,
          // Embeddings have no output tokens — record 0 so cost calc still applies (output rate is 0 for embedding models).
          outputTokens: 0,
        };
      },
    );
    vectorData = wrapped.data;
  } catch (error) {
    throw wrapProviderError(error, {
      service: "OpenAI",
      fallbackMessage: "Failed to generate embeddings.",
      rateLimitMessage: "OpenAI is rate-limited right now. Please retry shortly.",
      authMessage: "OpenAI authentication failed. Please check credentials.",
    });
  }

  const vector = vectorData[0]?.embedding;
  if (!vector?.length) {
    throw new Error("Embedding response missing vector data.");
  }

  await setCache(cacheKey, vector, 30 * 24 * 60 * 60); // cache 30 days
  return vector;
}
