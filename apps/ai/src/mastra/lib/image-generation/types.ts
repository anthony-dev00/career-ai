/**
 * Shared image-generation primitives used by both work-simulation and
 * curriculum generators. The actual pipeline (fal.ai call, R2 upload,
 * Pinecone dedup, Redis cache) can be added later — these types define
 * the contract the pipeline will consume.
 */

/**
 * Fal.ai model identifiers.
 *
 * Flux family (general-purpose diffusion, prompt-driven styling):
 * - `krea`    → high-quality, slower (~28 inference steps). Hero-tier Flux.
 * - `schnell` → fast, lower-fidelity (~4 inference steps). Small thumbnails.
 *
 * Recraft family (design-oriented, with explicit style-lock parameter):
 * - `recraftV3` → supports the full Recraft style taxonomy (e.g.
 *                 `digital_illustration/2d_art_poster`). V3 is chosen over V4
 *                 because fal.ai's V4 endpoint does not expose the style
 *                 parameter; the style lock is the whole reason to use Recraft
 *                 for flat editorial illustration instead of Flux.
 *
 * Curriculum lessons use Recraft V3. Work-simulation still mixes Krea/Schnell.
 */
export const FAL_MODELS = {
  krea: "fal-ai/flux/krea",
  schnell: "fal-ai/flux/schnell",
  recraftV3: "fal-ai/recraft/v3/text-to-image",
} as const;

export type FalModelId = (typeof FAL_MODELS)[keyof typeof FAL_MODELS];

/**
 * One entry in a preset table: the technical config (dimensions, model)
 * plus the compositional directive that shapes the enriched prompt.
 *
 * The directive is inserted between the shared style prefix and the
 * LLM-enriched scene description when building the final prompt.
 */
export interface ImagePreset {
  /** Pixel width of the generated image. */
  width: number;
  /** Pixel height of the generated image. */
  height: number;
  /** Fal.ai model to invoke. */
  model: FalModelId;
  /**
   * Composition directive — describes framing, subject density, and how
   * the image should "read" (hero shot, iconic thumbnail, category label,
   * etc.). Concatenated with the shared style prefix + enriched scene.
   */
  directive: string;
  /**
   * Recraft-only style lock (e.g. `digital_illustration/2d_art_poster`).
   * Flux models ignore this field — it's only consumed when `model` is
   * `FAL_MODELS.recraftV3`. See fal.ai Recraft V3 docs for the full
   * `realistic_image/*`, `digital_illustration/*`, `vector_illustration/*`
   * taxonomy. Vector styles cost 2× per image.
   */
  style?: string;
}

/**
 * A preset table — maps feature-specific context keys (scene type,
 * lesson section type) to the preset that governs how their images
 * should be generated.
 */
export type ImagePresetTable<TKey extends string> = Record<TKey, ImagePreset>;

/**
 * Context passed to the image generator alongside a natural-language
 * query. Used by the enrichment step to produce a scene description
 * grounded in the surrounding content.
 *
 * `presetKey` selects which entry in the feature's preset table applies.
 * `feature` disambiguates which preset table to consult.
 */
export interface ImageGenerationContext {
  feature: "work-simulation" | "curriculum";
  presetKey: string;

  /** Career cluster (work-sim) or lesson unit name (curriculum). */
  cluster?: string;
  /** Job role (work-sim) or course/subject (curriculum). */
  role?: string;
  /** Scene/section title. */
  title?: string;
  /** One-sentence summary of what's happening in the scene. */
  description?: string;
  /** Learning goal or objective for grounding. */
  goal?: string;
  /** Upstream session/lesson id — used as a storage prefix for R2 keys. */
  sessionId?: string;
}
