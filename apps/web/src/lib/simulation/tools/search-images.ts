import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { withLLMSpan } from "@thorneai/logger";

import { logger } from "@/lib/logger";
import { getCache, setCache } from "@/lib/cache";
import { searchBraveImages } from "@/lib/brave";
import { embedText } from "@/lib/embed";
import { getOpenAIClient } from "@/lib/openai";
import { getPineconeIndex } from "@/lib/pinecone";
import { searchUnsplash } from "@/lib/unsplash";
import { z } from "zod";

const EMBEDDING_DIMENSION = 1024;
const IMAGE_QUERY_MODEL = "gpt-4.1-nano";

type ExternalImageSource = "brave" | "unsplash";

type ExternalImageRecord = {
  id: string;
  url: string;
  description: string;
  source: ExternalImageSource;
};

export const SearchImageResult = z.object({
  text: z.string(),
  images: z.array(
    z.object({
      url: z.string().url(),
      description: z.string().nullable(),
    })
  ),
});
export type SearchImageResultType = z.infer<typeof SearchImageResult>;

async function rewriteQuery(
  query: string,
  organizationId?: string | null,
  userId?: string | null,
): Promise<string> {
  const openai = getOpenAIClient();
  if (!openai) return query;

  try {
    const { outputText } = await withLLMSpan(
      {
        system: "openai",
        model: IMAGE_QUERY_MODEL,
        operation: "chat",
        tenantId: organizationId ?? "unknown",
        userId: userId ?? undefined,
        promptTemplate: "simulation.search-images",
        sourceModule: SOURCE_MODULES.WORK_SIM_SCENE_IMAGE_SEARCH,
      },
      async () => {
        const r = await openai.responses.create({
          model: IMAGE_QUERY_MODEL,
          input: [
            {
              role: "user",
              content: [
                {
                  type: "input_text",
                  text: [
                    "Rewrite this into a short, 2-4 word stock-photo-friendly search term.",
                    "Avoid quotes or punctuation; prefer general workplace nouns.",
                    `Query: ${query}`,
                  ].join("\n"),
                },
              ],
            },
          ],
        });
        return {
          outputText: r.output_text,
          inputTokens: r.usage?.input_tokens,
          outputTokens: r.usage?.output_tokens,
          finishReason: undefined,
        };
      },
    );

    const candidate = outputText?.trim();
    if (!candidate) return query;
    const firstLine = candidate.split("\n")[0] ?? "";
    const unquoted = firstLine.replace(/^["'`]+|["'`]+$/g, "").trim();
    return unquoted || query;
  } catch (error) {
    logger.error({ error: String(error) }, "rewriteQuery failed; using original query");
    return query;
  }
}

async function embedQuery(query: string) {
  try {
    return await embedText(query, { dimensions: EMBEDDING_DIMENSION });
  } catch (error) {
    logger.error({ error: String(error) }, "embedQuery failed");
    return null;
  }
}

async function queryPinecone(
  query: string,
  topK: number
): Promise<SearchImageResultType | null> {
  if (!query.trim()) return null;

  const pineconeIndex = getPineconeIndex();
  const vector = await embedQuery(query);
  if (!vector) return null;
  const search = await pineconeIndex.query({
    vector,
    topK,
    includeMetadata: true,
  });

  const matches =
    search?.matches
      ?.map((m) => {
        const metadata = (m.metadata ?? {}) as Record<string, unknown>;
        const url = typeof metadata.url === "string" ? metadata.url : null;
        if (!url) return null;
        const description =
          typeof metadata.description === "string"
            ? metadata.description
            : "No description";
        return { url, description };
      })
      .filter(
        (item): item is { url: string; description: string } => item !== null
      ) ?? [];

  if (!matches.length) return null;

  return {
    text: `Found ${matches.length} image(s) from Pinecone for "${query}".`,
    images: matches.slice(0, topK),
  };
}

async function upsertPinecone(query: string, images: ExternalImageRecord[]) {
  if (!query.trim() || !images.length) return;

  const pineconeIndex = getPineconeIndex();
  const vector = await embedQuery(query);
  if (!vector) return;
  const vectors = await Promise.all(
    images.map(async (img) => ({
      id: `${img.source}-${img.id}`,
      values: vector,
      metadata: {
        url: img.url,
        description: img.description,
        source: img.source,
        query,
      },
    }))
  );

  await pineconeIndex.upsert(vectors);
}

async function searchBrave(
  query: string,
  topK: number
): Promise<{ text: string; images: ExternalImageRecord[] } | null> {
  const results = await searchBraveImages(query, Math.max(topK, 5));
  if (!results.length) return null;

  const images: ExternalImageRecord[] = results.map((img) => ({
    id: img.id,
    url: img.url,
    description: img.description,
    source: "brave",
  }));

  return {
    text: `Brave images for "${query}"`,
    images: images.slice(0, topK),
  };
}

async function searchUnsplashFallback(
  query: string,
  topK: number
): Promise<{ text: string; images: ExternalImageRecord[] } | null> {
  const results = await searchUnsplash(query);
  if (!results.length) return null;

  const images: ExternalImageRecord[] = results.map((img) => ({
    id: img.id,
    url: img.url,
    description: img.description,
    source: "unsplash",
  }));

  return {
    text: `Unsplash images for "${query}"`,
    images: images.slice(0, topK),
  };
}

export async function searchImages(
  query: string,
  topK = 3,
  options: { organizationId?: string | null; userId?: string | null } = {},
): Promise<SearchImageResultType> {
  const cacheKey = `searchImages:v2:${query}:${topK}`;

  try {
    const cached = await getCache<SearchImageResultType>(cacheKey);
    if (cached) {
      return cached;
    }

    const pineconeHit = await queryPinecone(query, topK);
    if (pineconeHit) {
      await setCache(cacheKey, pineconeHit, 24 * 60 * 60);
      return pineconeHit;
    }

    const rewritten = await rewriteQuery(query, options.organizationId, options.userId);

    const brave = await searchBrave(rewritten, topK);
    if (brave) {
      await upsertPinecone(query, brave.images);
      const response = {
        text: brave.text,
        images: brave.images.map((img) => ({
          url: img.url,
          description: img.description || query,
        })),
      };
      await setCache(cacheKey, response, 24 * 60 * 60);
      return response;
    }

    const unsplash = await searchUnsplashFallback(rewritten, topK);
    if (unsplash) {
      await upsertPinecone(query, unsplash.images);
      const response = {
        text: unsplash.text,
        images: unsplash.images.map((img) => ({
          url: img.url,
          description: img.description || query,
        })),
      };
      await setCache(cacheKey, response, 24 * 60 * 60);
      return response;
    }

    const empty: SearchImageResultType = {
      text: `No matching images found for "${query}"`,
      images: [],
    };
    await setCache(cacheKey, empty, 3600);
    return empty;
  } catch (err) {
    logger.error({ error: String(err) }, "searchImages error");
    return { text: "Error during image search.", images: [] };
  }
}
