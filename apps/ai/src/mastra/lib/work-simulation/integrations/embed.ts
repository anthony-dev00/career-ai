import { getCache, setCache } from "./cache";
import { getOpenAIClient } from "./openai";
import { wrapProviderError } from "./provider-errors";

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
};

export async function embedText(
  text: string,
  options: EmbedTextOptions = {},
): Promise<number[]> {
  const openai = getOpenAIClient();
  if (!openai) {
    throw new Error("OpenAI API key missing – cannot generate embeddings.");
  }

  const cleaned = text.trim().toLowerCase();
  const targetDimensions =
    typeof options.dimensions === "number"
      ? options.dimensions
      : DEFAULT_EMBED_DIMENSIONS > 0
        ? DEFAULT_EMBED_DIMENSIONS
        : undefined;

  const cacheKey = `embed:${cleaned}:${targetDimensions ?? "full"}:${
    options.model ?? "default"
  }`;

  const cached = await getCache<number[]>(cacheKey);
  if (cached) {
    return cached;
  }

  let response: Awaited<ReturnType<typeof openai.embeddings.create>>;
  try {
    response = await openai.embeddings.create({
      model: options.model ?? DEFAULT_EMBED_MODEL,
      input: cleaned,
      ...(targetDimensions ? { dimensions: targetDimensions } : {}),
    });
  } catch (error) {
    throw wrapProviderError(error, {
      service: "OpenAI",
      fallbackMessage: "Failed to generate embeddings.",
      rateLimitMessage: "OpenAI is rate-limited right now. Please retry shortly.",
      authMessage: "OpenAI authentication failed. Please check credentials.",
    });
  }

  const vector = response.data[0]?.embedding;
  if (!vector?.length) {
    throw new Error("Embedding response missing vector data.");
  }

  await setCache(cacheKey, vector, 30 * 24 * 60 * 60);
  return vector;
}
