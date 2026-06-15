import { createHash } from "crypto";

import { z } from "zod";

import { imageGenerationLogger } from "../../logger";
import { getCache, setCache } from "../work-simulation/integrations/cache";
import { embedText } from "../work-simulation/integrations/embed";
import { getOpenAIClient } from "../work-simulation/integrations/openai";
import { getPineconeIndex } from "../work-simulation/integrations/pinecone";
import { searchUnsplash as searchUnsplashSource } from "../work-simulation/integrations/unsplash";

import { generateFalImage } from "./fal";
import { CURRICULUM_IMAGE_PRESETS } from "./presets/curriculum";
import { WORK_SIMULATION_IMAGE_PRESETS } from "./presets/work-simulation";
import { uploadImageToR2 } from "./r2";
import { ENRICHMENT_SYSTEM_PROMPT, buildFullPrompt } from "./style";
import { FAL_MODELS, type ImageGenerationContext, type ImagePreset } from "./types";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const EMBEDDING_DIMENSION = 1024;
const ENRICHMENT_MODEL = "gpt-5-nano";
const QUERY_SIMILARITY_THRESHOLD = 0.92;
const IMAGE_DEDUP_THRESHOLD = 0.95;
const CACHE_TTL_SECONDS = 7 * 24 * 60 * 60;
const ENRICHMENT_TIMEOUT_MS = 30_000;

// Pinecone namespaces are shared across features on purpose — the visual
// style is identical across work-sim and curriculum, so cross-feature
// cache hits are a feature, not a leak.
const IMAGE_QUERY_NAMESPACE =
  process.env.PINECONE_IMAGE_QUERY_NAMESPACE ?? "image-queries";
const IMAGE_PROMPT_NAMESPACE =
  process.env.PINECONE_IMAGE_PROMPT_NAMESPACE ?? "image-prompts";

// ---------------------------------------------------------------------------
// Concurrency limiter
// ---------------------------------------------------------------------------

const IMAGE_GENERATION_CONCURRENCY = (() => {
  const raw = Number(process.env.IMAGE_GENERATION_CONCURRENCY ?? "3");
  return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 3;
})();

/**
 * Process-wide promise-based limiter. Caps concurrent fal.ai generations
 * regardless of how many agent tools or scenes request images in
 * parallel. Without this, unbounded Promise.all() calls can trigger 50+
 * simultaneous API requests and rate-limit the account.
 */
function createLimiter(concurrency: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  return <T>(fn: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const run = () => {
        active++;
        fn()
          .then(resolve, reject)
          .finally(() => {
            active--;
            if (queue.length > 0) queue.shift()!();
          });
      };
      active < concurrency ? run() : queue.push(run);
    });
}

const limitImageGeneration = createLimiter(IMAGE_GENERATION_CONCURRENCY);

// ---------------------------------------------------------------------------
// Result schema
// ---------------------------------------------------------------------------

export const GeneratedImageResult = z.object({
  text: z.string(),
  images: z.array(
    z.object({
      url: z.string().url(),
      description: z.string().nullable(),
    }),
  ),
});

export type GeneratedImageResultType = z.infer<typeof GeneratedImageResult>;

// ---------------------------------------------------------------------------
// Preset + storage key resolution
// ---------------------------------------------------------------------------

function resolvePreset(context: ImageGenerationContext): ImagePreset {
  if (context.feature === "curriculum") {
    const table = CURRICULUM_IMAGE_PRESETS;
    return (
      (table as Record<string, ImagePreset>)[context.presetKey] ?? table.default
    );
  }
  const table = WORK_SIMULATION_IMAGE_PRESETS;
  return (
    (table as Record<string, ImagePreset>)[context.presetKey] ?? table.default
  );
}

function storagePrefix(
  feature: ImageGenerationContext["feature"],
): "work-sim-images" | "curriculum-images" {
  return feature === "curriculum" ? "curriculum-images" : "work-sim-images";
}

function imageStorageKey(
  feature: ImageGenerationContext["feature"],
  sessionId: string | undefined,
  prompt: string,
): string {
  const hash = createHash("sha256").update(prompt).digest("hex").slice(0, 16);
  const prefix = sessionId ?? "shared";
  return `${storagePrefix(feature)}/${prefix}/${hash}.webp`;
}

// ---------------------------------------------------------------------------
// Prompt enrichment (LLM turns vague query into concrete scene)
// ---------------------------------------------------------------------------

async function enrichPrompt(
  query: string,
  context: ImageGenerationContext,
  variationNonce?: string,
): Promise<string> {
  const openai = getOpenAIClient();
  if (!openai) return query;

  const contextLines: string[] = [];
  if (context.cluster) contextLines.push(`- Career cluster: ${context.cluster}`);
  if (context.role) contextLines.push(`- Role: ${context.role}`);
  contextLines.push(`- Feature: ${context.feature}`);
  contextLines.push(`- Image type: ${context.presetKey}`);
  if (context.title) contextLines.push(`- Title: ${context.title}`);
  if (context.description)
    contextLines.push(`- What's happening: ${context.description}`);
  if (context.goal) contextLines.push(`- Learning goal: ${context.goal}`);

  const userPrompt = [
    "Scene context:",
    ...contextLines,
    "",
    `Original image query: "${query}"`,
    ...(variationNonce
      ? [
          "",
          `Variation seed: ${variationNonce} — produce a scene visibly different from previous outputs for the same query.`,
        ]
      : []),
    "",
    "Describe the specific physical scene to illustrate this.",
    "Name real objects. Describe a real action. Be concrete.",
  ].join("\n");

  try {
    const response = await openai.responses.create(
      {
        model: ENRICHMENT_MODEL,
        input: [
          { role: "system", content: ENRICHMENT_SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
      },
      { timeout: ENRICHMENT_TIMEOUT_MS },
    );

    const candidate = response.output_text?.trim();
    if (!candidate) return query;

    const firstLine = candidate.split("\n")[0] ?? "";
    const cleaned = firstLine.replace(/^["'`]+|["'`]+$/g, "").trim();
    return cleaned || query;
  } catch (error) {
    imageGenerationLogger.error("[enrichPrompt] failed.", {
      message: error instanceof Error ? error.message : String(error),
      status: (error as { status?: number })?.status,
      code: (error as { code?: string })?.code,
      model: ENRICHMENT_MODEL,
      query,
    });
    return query;
  }
}

// ---------------------------------------------------------------------------
// Cache + dedup helpers
// ---------------------------------------------------------------------------

function cacheKey(
  query: string,
  topK: number,
  feature: ImageGenerationContext["feature"],
  presetKey: string,
) {
  return `generateImage:v1:${feature}:${presetKey}:${query}:${topK}:${QUERY_SIMILARITY_THRESHOLD}`;
}

async function searchRedis(
  query: string,
  topK: number,
  feature: ImageGenerationContext["feature"],
  presetKey: string,
): Promise<GeneratedImageResultType | null> {
  return getCache<GeneratedImageResultType>(
    cacheKey(query, topK, feature, presetKey),
  );
}

async function saveToRedis(
  query: string,
  topK: number,
  feature: ImageGenerationContext["feature"],
  presetKey: string,
  result: GeneratedImageResultType,
) {
  await setCache(
    cacheKey(query, topK, feature, presetKey),
    result,
    CACHE_TTL_SECONDS,
  );
}

async function embedQuery(text: string) {
  try {
    return await embedText(text, { dimensions: EMBEDDING_DIMENSION });
  } catch (error) {
    imageGenerationLogger.error("[embedQuery] failed.", {
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : undefined,
    });
    return null;
  }
}

async function searchPineconeQueries(
  query: string,
  topK: number,
): Promise<{
  result: GeneratedImageResultType | null;
  queryVector: number[] | null;
}> {
  if (!query.trim()) return { result: null, queryVector: null };

  try {
    const vector = await embedQuery(query);
    if (!vector) return { result: null, queryVector: null };

    const pineconeIndex = getPineconeIndex();
    const search = await pineconeIndex.namespace(IMAGE_QUERY_NAMESPACE).query({
      vector,
      topK,
      includeMetadata: true,
    });

    const matches =
      search.matches
        ?.map((match) => {
          const metadata = (match.metadata ?? {}) as Record<string, unknown>;
          const url = typeof metadata.url === "string" ? metadata.url : null;
          if (!url) return null;

          const score = typeof match.score === "number" ? match.score : 0;
          const description =
            typeof metadata.description === "string"
              ? metadata.description
              : "No description";

          return { url, description, score };
        })
        .filter(
          (item): item is { url: string; description: string; score: number } =>
            item !== null && item.score >= QUERY_SIMILARITY_THRESHOLD,
        ) ?? [];

    const confidentMatches = matches
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((item) => ({ url: item.url, description: item.description }));

    if (!confidentMatches.length) return { result: null, queryVector: vector };

    return {
      result: {
        text: `Found ${confidentMatches.length} cached image(s) for "${query}".`,
        images: confidentMatches,
      },
      queryVector: vector,
    };
  } catch (error) {
    imageGenerationLogger.error("[searchPineconeQueries] failed.", {
      query,
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : undefined,
    });
    return { result: null, queryVector: null };
  }
}

/**
 * Check whether a semantically similar image has already been generated.
 *
 * IMPORTANT: We embed only the **enriched scene description** — NOT the
 * full assembled prompt (which includes a large constant style prefix/
 * suffix). Embedding the full prompt caused every same-scene-type query
 * to match at >0.95 cosine similarity because ~80% of the full prompt is
 * identical boilerplate, making dedup useless.
 */
async function checkImageDedup(enrichedScene: string): Promise<{
  url: string | null;
  sceneVector: number[] | null;
}> {
  try {
    const vector = await embedQuery(enrichedScene);
    if (!vector) return { url: null, sceneVector: null };

    const pineconeIndex = getPineconeIndex();
    const search = await pineconeIndex.namespace(IMAGE_PROMPT_NAMESPACE).query({
      vector,
      topK: 1,
      includeMetadata: true,
    });

    const topMatch = search.matches?.[0];
    if (!topMatch) return { url: null, sceneVector: vector };

    const score = typeof topMatch.score === "number" ? topMatch.score : 0;
    if (score < IMAGE_DEDUP_THRESHOLD) return { url: null, sceneVector: vector };

    const metadata = (topMatch.metadata ?? {}) as Record<string, unknown>;
    const url = typeof metadata.url === "string" ? metadata.url : null;
    return { url, sceneVector: vector };
  } catch (error) {
    imageGenerationLogger.error("[checkImageDedup] failed.", {
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : undefined,
    });
    return { url: null, sceneVector: null };
  }
}

/**
 * Persist a generation result to Redis + Pinecone caches.
 *
 * Accepts pre-computed vectors from earlier pipeline stages to avoid
 * redundant embedding API calls.
 */
async function persistGeneration(params: {
  query: string;
  topK: number;
  feature: ImageGenerationContext["feature"];
  presetKey: string;
  enrichedScene: string;
  fullPrompt: string;
  r2Url: string;
  queryVector?: number[] | null;
  sceneVector?: number[] | null;
}) {
  const {
    query,
    topK,
    feature,
    presetKey,
    enrichedScene,
    fullPrompt,
    r2Url,
  } = params;

  const result: GeneratedImageResultType = {
    text: `Generated image for "${query}".`,
    images: [{ url: r2Url, description: enrichedScene }],
  };

  try {
    const vector = params.queryVector ?? (await embedQuery(query));
    const sceneVector = params.sceneVector ?? (await embedQuery(enrichedScene));
    const pineconeIndex = getPineconeIndex();

    const tasks: Promise<unknown>[] = [
      saveToRedis(query, topK, feature, presetKey, result),
    ];

    if (vector) {
      tasks.push(
        pineconeIndex.namespace(IMAGE_QUERY_NAMESPACE).upsert([
          {
            id: `query-${createHash("sha256").update(query).digest("hex").slice(0, 16)}`,
            values: vector,
            metadata: { url: r2Url, description: enrichedScene, query },
          },
        ]),
      );
    }

    if (sceneVector) {
      // Full-prompt hash as record id (deterministic key), scene-only
      // vector as the similarity payload (see checkImageDedup note).
      const hash = createHash("sha256")
        .update(fullPrompt)
        .digest("hex")
        .slice(0, 16);
      tasks.push(
        pineconeIndex.namespace(IMAGE_PROMPT_NAMESPACE).upsert([
          {
            id: `prompt-${hash}`,
            values: sceneVector,
            metadata: { url: r2Url, description: enrichedScene, query },
          },
        ]),
      );
    }

    await Promise.all(tasks);
  } catch (error) {
    imageGenerationLogger.error("[persistGeneration] failed.", {
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : undefined,
    });
  }
}

// ---------------------------------------------------------------------------
// Unsplash fallback
// ---------------------------------------------------------------------------

async function searchUnsplash(
  query: string,
  topK: number,
): Promise<GeneratedImageResultType | null> {
  try {
    const results = await searchUnsplashSource(query);
    if (!results.length) return null;

    return {
      text: `Unsplash fallback images for "${query}".`,
      images: results.slice(0, topK).map((image) => ({
        url: image.url,
        description: image.description,
      })),
    };
  } catch (error) {
    imageGenerationLogger.error("[searchUnsplash] failed.", {
      query,
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : undefined,
    });
    return null;
  }
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

/**
 * Generate (or retrieve from cache) a brand-consistent illustration.
 *
 * Wraps the inner pipeline with a process-wide concurrency limiter so
 * unbounded Promise.all() calls from agent tools cannot open dozens of
 * simultaneous fal.ai connections.
 */
export interface GenerateImageOptions {
  forceRegenerate?: boolean;
  variationNonce?: string;
}

export function generateImage(
  query: string,
  context: ImageGenerationContext,
  topK = 1,
  options: GenerateImageOptions = {},
): Promise<GeneratedImageResultType> {
  return limitImageGeneration(() =>
    generateImageInner(query, context, topK, options),
  );
}

async function generateImageInner(
  query: string,
  context: ImageGenerationContext,
  topK: number,
  options: GenerateImageOptions,
): Promise<GeneratedImageResultType> {
  const { forceRegenerate = false, variationNonce } = options;
  const { feature, presetKey } = context;
  const preset = resolvePreset(context);

  const logCtx = {
    query: query.slice(0, 80),
    feature,
    presetKey,
    sessionId: context.sessionId,
  };

  if (!forceRegenerate) {
    try {
      const cached = await searchRedis(query, topK, feature, presetKey);
      if (cached) {
        imageGenerationLogger.info("[generateImage] Redis cache hit.", logCtx);
        return cached;
      }
    } catch (error) {
      imageGenerationLogger.error(
        "[generateImage] Redis read failed, skipping.",
        {
          ...logCtx,
          message: error instanceof Error ? error.message : String(error),
          name: error instanceof Error ? error.name : undefined,
        },
      );
    }
  }

  try {
    let queryVector: number[] | null = null;

    if (!forceRegenerate) {
      const pineconeQuery = await searchPineconeQueries(query, topK);
      queryVector = pineconeQuery.queryVector;
      if (pineconeQuery.result) {
        imageGenerationLogger.info(
          "[generateImage] Pinecone query cache hit.",
          logCtx,
        );
        void saveToRedis(query, topK, feature, presetKey, pineconeQuery.result);
        return pineconeQuery.result;
      }
    }

    const enrichedScene = await enrichPrompt(query, context, variationNonce);
    imageGenerationLogger.info("[generateImage] Prompt enriched.", {
      ...logCtx,
      enrichedScene: enrichedScene.slice(0, 120),
    });
    // Recraft V3's `style` param (e.g. `digital_illustration/2d_art_poster`)
    // locks the aesthetic, and the endpoint caps prompts at ~1000 chars,
    // so skip the Flux-era STYLE_PREFIX/SUFFIX in that branch.
    const fullPrompt = buildFullPrompt(enrichedScene, preset.directive, {
      compact: preset.model === FAL_MODELS.recraftV3,
    });

    let sceneVector: number[] | null = null;
    if (!forceRegenerate) {
      const dedup = await checkImageDedup(enrichedScene);
      sceneVector = dedup.sceneVector;
      if (dedup.url) {
        imageGenerationLogger.info(
          "[generateImage] Dedup hit — reusing existing image.",
          { ...logCtx, dedupUrl: dedup.url.slice(0, 100) },
        );
        const result: GeneratedImageResultType = {
          text: `Reused existing image for "${query}".`,
          images: [{ url: dedup.url, description: enrichedScene }],
        };
        void persistGeneration({
          query,
          topK,
          feature,
          presetKey,
          enrichedScene,
          fullPrompt,
          r2Url: dedup.url,
          queryVector,
          sceneVector,
        });
        return result;
      }
    }

    // 5. Generate with fal.ai.
    imageGenerationLogger.info("[generateImage] Generating with fal.ai.", {
      ...logCtx,
      model: preset.model,
      width: preset.width,
      height: preset.height,
    });
    const falResult = await generateFalImage(
      fullPrompt,
      preset.width,
      preset.height,
      preset.model,
      preset.style,
    );

    if (!falResult) {
      imageGenerationLogger.warn(
        "[generateImage] fal.ai returned null — falling back to Unsplash.",
        logCtx,
      );
      const unsplashResult = await searchUnsplash(query, topK);
      if (unsplashResult) return unsplashResult;
      return { text: `No image generated for "${query}".`, images: [] };
    }

    // 6. Upload to R2 and construct a relative /api/images/<key> path.
    //    The frontend /api/images route generates a fresh R2 signed URL
    //    on demand. Falls back to the ephemeral fal.ai CDN URL if upload
    //    fails so the scene still renders immediately.
    const storageKey = imageStorageKey(feature, context.sessionId, fullPrompt);
    const r2Result = await uploadImageToR2({
      sourceUrl: falResult.url,
      key: storageKey,
    });

    // If R2 upload failed, serve the ephemeral fal.ai CDN URL so the
    // current request still renders — but DO NOT cache it. Persisting
    // the ephemeral URL into Redis/Pinecone would hand out expiring
    // links on future cache hits, producing broken images for users.
    if (!r2Result) {
      imageGenerationLogger.warn(
        "[generateImage] R2 upload failed — serving fal.ai CDN URL without caching.",
        logCtx,
      );
      return {
        text: `Generated image for "${query}".`,
        images: [{ url: falResult.url, description: enrichedScene }],
      };
    }

    const permanentUrl = `/api/images/${r2Result.key}`;

    if (!forceRegenerate) {
      void persistGeneration({
        query,
        topK,
        feature,
        presetKey,
        enrichedScene,
        fullPrompt,
        r2Url: permanentUrl,
        queryVector,
        sceneVector,
      });
    }

    imageGenerationLogger.info("[generateImage] Image generated.", {
      ...logCtx,
      permanentUrl: permanentUrl.slice(0, 100),
    });

    return {
      text: `Generated image for "${query}".`,
      images: [{ url: permanentUrl, description: enrichedScene }],
    };
  } catch (error) {
    imageGenerationLogger.error("[generateImage] pipeline error.", {
      ...logCtx,
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : undefined,
    });

    const unsplashResult = await searchUnsplash(query, topK);
    if (unsplashResult) return unsplashResult;

    return { text: "Error during image generation.", images: [] };
  }
}
