import { z } from "zod";
import { workSimulationLogger } from "../../../logger";

import { getCache, setCache } from "../integrations/cache";
import { searchBraveImages } from "../integrations/brave";
import { embedText } from "../integrations/embed";
import { getOpenAIClient } from "../integrations/openai";
import { getPineconeIndex } from "../integrations/pinecone";
import { searchUnsplash as searchUnsplashSource } from "../integrations/unsplash";

const EMBEDDING_DIMENSION = 1024;
const IMAGE_QUERY_MODEL = "gpt-4.1-nano";
const IMAGE_SIMILARITY_SCORE_THRESHOLD = 0.5;
const SEARCH_IMAGES_TTL_SECONDS = 7 * 24 * 60 * 60;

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
    }),
  ),
});

export type SearchImageResultType = z.infer<typeof SearchImageResult>;

function cacheKey(query: string, topK: number) {
  return `searchImages:v3:${query}:${topK}:${IMAGE_SIMILARITY_SCORE_THRESHOLD}`;
}

async function searchRedis(
  query: string,
  topK: number,
): Promise<SearchImageResultType | null> {
  return getCache<SearchImageResultType>(cacheKey(query, topK));
}

async function saveToRedis(
  query: string,
  topK: number,
  result: SearchImageResultType,
) {
  await setCache(cacheKey(query, topK), result, SEARCH_IMAGES_TTL_SECONDS);
}

async function rewriteQuery(query: string) {
  const openai = getOpenAIClient();
  if (!openai) {
    return query;
  }

  try {
    const response = await openai.responses.create({
      model: IMAGE_QUERY_MODEL,
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: [
                "Rewrite this into a short, 1 sentence short and appropriate length stock-photo-friendly search term to be searched in search engines for accurate results.",
                "Avoid quotes or punctuation; prefer general workplace nouns.",
                `Query: ${query}`,
              ].join("\n"),
            },
          ],
        },
      ],
      store: false,
    });

    const candidate = response.output_text?.trim();
    if (!candidate) {
      return query;
    }

    const firstLine = candidate.split("\n")[0] ?? "";
    const unquoted = firstLine.replace(/^["'`]+|["'`]+$/g, "").trim();
    if (!unquoted) {
      return query;
    }

    return unquoted;
  } catch (error) {
    workSimulationLogger.error("[WorkSimulation][Images] rewriteQuery failed.", { error });
    return query;
  }
}

async function embedQuery(query: string) {
  try {
    return await embedText(query, { dimensions: EMBEDDING_DIMENSION });
  } catch (error) {
    workSimulationLogger.error("[WorkSimulation][Images] embedQuery failed.", { error });
    return null;
  }
}

async function searchPinecone(
  query: string,
  topK: number,
): Promise<SearchImageResultType | null> {
  if (!query.trim()) {
    return null;
  }

  try {
    const vector = await embedQuery(query);
    if (!vector) {
      return null;
    }

    const pineconeIndex = getPineconeIndex();
    const search = await pineconeIndex.query({
      vector,
      topK,
      includeMetadata: true,
    });

    const matches =
      search.matches
        ?.map((match) => {
          const metadata = (match.metadata ?? {}) as Record<string, unknown>;
          const url = typeof metadata.url === "string" ? metadata.url : null;
          if (!url) {
            return null;
          }

          const score = typeof match.score === "number" ? match.score : 0;
          const description =
            typeof metadata.description === "string"
              ? metadata.description
              : "No description";

          return { url, description, score };
        })
        .filter(
          (
            item: { url: string; description: string; score: number } | null,
          ): item is {
            url: string;
            description: string;
            score: number;
          } => item !== null && item.score >= IMAGE_SIMILARITY_SCORE_THRESHOLD,
        ) ?? [];

    const confidentMatches = matches
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((item) => ({
        url: item.url,
        description: item.description,
      }));

    if (!confidentMatches.length) {
      return null;
    }

    return {
      text: `Found ${confidentMatches.length} high-confidence image(s) from Pinecone for "${query}".`,
      images: confidentMatches,
    };
  } catch (error) {
    workSimulationLogger.error("[WorkSimulation][Images] searchPinecone failed.", { query, error });
    return null;
  }
}

async function saveToPinecone(query: string, images: ExternalImageRecord[]) {
  if (!query.trim() || !images.length) {
    return;
  }

  const vector = await embedQuery(query);
  if (!vector) {
    return;
  }

  const pineconeIndex = getPineconeIndex();
  const vectors = images.map((image) => ({
    id: `${image.source}-${image.id}`,
    values: vector,
    metadata: {
      url: image.url,
      description: image.description,
      source: image.source,
      query,
    },
  }));

  await pineconeIndex.upsert(vectors);
}

async function persistImageSearch(
  queries: string[],
  topK: number,
  sourceText: string,
  sourceImages: ExternalImageRecord[],
) {
  if (!sourceImages.length) {
    return;
  }

  const dedupedQueries = [
    ...new Set(queries.map((item) => item.trim()).filter(Boolean)),
  ];
  const persistTasks = dedupedQueries.map(async (persistQuery) => {
    const redisResult = buildSearchResult(
      sourceText,
      sourceImages,
      persistQuery,
    );
    const pineconeTask = saveToPinecone(persistQuery, sourceImages);
    const redisTask = saveToRedis(persistQuery, topK, redisResult);
    await Promise.all([pineconeTask, redisTask]);
  });

  await Promise.all(persistTasks);
}

async function searchBrave(query: string, topK: number) {
  try {
    const results = await searchBraveImages(query, Math.max(topK, 5));
    if (!results.length) {
      return null;
    }

    const images: ExternalImageRecord[] = results
      .filter((image): image is NonNullable<typeof image> => image !== null)
      .map((image) => ({
        id: image.id,
        url: image.url,
        description: image.description,
        source: "brave",
      }));

    return {
      text: `Brave images for "${query}"`,
      images: images.slice(0, topK),
    };
  } catch (error) {
    workSimulationLogger.error("[WorkSimulation][Images] searchBrave failed.", { query, error });
    return null;
  }
}

async function searchUnsplash(query: string, topK: number) {
  try {
    const results = await searchUnsplashSource(query);
    if (!results.length) {
      return null;
    }

    const images: ExternalImageRecord[] = results.map((image) => ({
      id: image.id,
      url: image.url,
      description: image.description,
      source: "unsplash",
    }));

    return {
      text: `Unsplash images for "${query}"`,
      images: images.slice(0, topK),
    };
  } catch (error) {
    workSimulationLogger.error("[WorkSimulation][Images] searchUnsplash failed.", { query, error });
    return null;
  }
}

function buildSearchResult(
  text: string,
  sourceImages: ExternalImageRecord[],
  query: string,
) {
  return {
    text,
    images: sourceImages.map((image) => ({
      url: image.url,
      description: image.description || query,
    })),
  };
}

export async function searchImages(
  query: string,
  topK = 3,
): Promise<SearchImageResultType> {
  const cached = await searchRedis(query, topK);
  if (cached) {
    return cached;
  }

  try {
    const pineconeHit = await searchPinecone(query, topK);
    if (pineconeHit) {
      void saveToRedis(query, topK, pineconeHit);
      return pineconeHit;
    }

    const rewritten = await rewriteQuery(query);
    const persistQueries = [query, rewritten];
    const brave = await searchBrave(rewritten, topK);

    if (brave) {
      const response = buildSearchResult(brave.text, brave.images, query);
      void persistImageSearch(persistQueries, topK, brave.text, brave.images);
      return response;
    }

    const unsplash = await searchUnsplash(rewritten, topK);
    if (unsplash) {
      const response = buildSearchResult(unsplash.text, unsplash.images, query);
      void persistImageSearch(
        persistQueries,
        topK,
        unsplash.text,
        unsplash.images,
      );
      return response;
    }

    const emptyResult: SearchImageResultType = {
      text: `No matching images found for "${query}"`,
      images: [],
    };

    return emptyResult;
  } catch (error) {
    workSimulationLogger.error("[WorkSimulation][Images] searchImages error.", { error });
    return {
      text: "Error during image search.",
      images: [],
    };
  }
}
