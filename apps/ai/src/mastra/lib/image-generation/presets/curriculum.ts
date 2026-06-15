import { FAL_MODELS, type ImagePresetTable } from "../types";

/**
 * Image types embedded in a generated curriculum lesson.
 *
 * Aligned with the lesson's section headings (see lesson-prompt.ts):
 *   - `hero`            → banner at the top of the lesson page
 *   - `concept`         → illustration inside the Key Concepts section
 *   - `vocabulary`      → small illustration for a vocabulary term card
 *   - `activity`        → illustration framing an :::activity-step
 *   - `realWorld`       → concrete scenario in the Real-World Connection
 *   - `summary`         → optional closing motif for the Summary section
 *   - `default`         → fallback when the caller has no specific type
 *
 * Every type uses Recraft V3 with a locked style. Recraft is our official
 * curriculum model because:
 *   - Native style mode eliminates the "fighting Flux's photorealism
 *     training distribution" problem that bloats prompt prefixes.
 *   - Better anatomy/hand consistency in flat illustration outputs.
 *   - Per-lesson visual cohesion via a locked style parameter rather
 *     than hoping prompt language holds across N images.
 * V3 (not V4) is used because fal.ai's V4 endpoint does not expose the
 * style parameter — and the style lock is the whole point.
 *
 * Style choices (validated against sandbox A/B of editorial vs roundish_flat
 * on a real concept-slot prompt):
 *   - `vector_illustration/roundish_flat` is the primary style for
 *     scene-driven slots (hero, concept, activity, realWorld, summary,
 *     default). Wins on: prop integration (the organic background blob
 *     ties every element into one scene instead of floating disconnected
 *     on whitespace like editorial does), text rendering (titles come out
 *     legible, not gibberish), and polished character design. Vector
 *     output means perfect scaling from 512px thumbnails to 1024px banners.
 *   - `vector_illustration/line_art` is the exception for `vocabulary`
 *     thumbnails. Outline-only silhouettes read at small sizes where
 *     fuller styles get muddy, and they visually differentiate vocab
 *     cards from the rest of the lesson (a feature, not a bug).
 *
 * Pricing: $0.04 per image at V3 (any tier, any size).
 */
export type CurriculumImageType =
  | "hero"
  | "concept"
  | "vocabulary"
  | "activity"
  | "realWorld"
  | "summary"
  | "default";

const DIRECTIVES: Record<CurriculumImageType, string> = {
  hero: [
    "Wide banner composition for the top of a lesson page.",
    "Inviting, aspirational framing that hints at the lesson topic",
    "without being literal. One or two student-age figures engaged",
    "in a relevant activity, surrounded by 2-3 subtle contextual",
    "objects. Panoramic feel with generous negative space on one",
    "side so an overlaid lesson title reads cleanly.",
  ].join(" "),
  concept: [
    "Conceptual illustration for a Key Concepts section.",
    "Depict ONE idea through a single concrete action or object",
    "arrangement — never an abstract symbol. If showing a process,",
    "stage it as a clear before/after or left/right arrangement.",
    "Eye-level perspective, medium zoom, single focal subject.",
  ].join(" "),
  vocabulary: [
    "Small iconic illustration for a vocabulary term card.",
    "Represent the term through ONE unambiguous concrete object or",
    "action, centered with generous padding. Must read at thumbnail",
    "size in a term-card grid. Clear silhouette, minimal background.",
    "Each term image should feel visually distinct from siblings.",
  ].join(" "),
  activity: [
    "Illustration framing a student activity step. Show a student-age",
    "learner actively doing the activity — typing, writing, reviewing,",
    "discussing — with the relevant platform tool (journal, planner,",
    "career explorer) implied through context. Warm, encouraging mood.",
    "Medium shot, eye-level, single figure and one or two objects.",
  ].join(" "),
  realWorld: [
    "Concrete real-world scenario illustration. Show a named",
    "professional in a specific workplace performing the exact",
    "action described in the narrative. Include 2-3 contextual",
    "tools or surroundings that anchor the scene. Eye-level,",
    'slight warmth. Conveys "this is where this idea lives."',
  ].join(" "),
  summary: [
    "Quiet closing motif for a lesson summary. Minimal composition —",
    "one reflective figure or one symbolic object arrangement, lots of",
    "negative space, soft mood. Feels like a gentle recap rather than",
    "a new scene. Works as an end-of-page visual rest.",
  ].join(" "),
  default: [
    "Balanced mid-shot composition with a single clear subject.",
    "Neutral framing suitable for general-purpose lesson illustration.",
  ].join(" "),
};

/**
 * Preset table for curriculum lesson images.
 *
 * Every scene-driven slot uses the same `roundish_flat` style so a lesson's
 * seven images read as one system. Vocabulary is the deliberate exception —
 * `line_art` for small crisp silhouettes. Dimensions:
 *   - 1024×576 for wide surfaces (hero, activity, realWorld, default)
 *   - 1024×768 for concept illustrations where vertical detail helps
 *   - 512×512 for vocabulary thumbnails and summary motifs
 */
const SCENE_STYLE = "vector_illustration/roundish_flat";
const VOCAB_STYLE = "vector_illustration/line_art";

export const CURRICULUM_IMAGE_PRESETS: ImagePresetTable<CurriculumImageType> = {
  hero: {
    width: 1024,
    height: 576,
    model: FAL_MODELS.recraftV3,
    directive: DIRECTIVES.hero,
    style: SCENE_STYLE,
  },
  concept: {
    width: 1024,
    height: 768,
    model: FAL_MODELS.recraftV3,
    directive: DIRECTIVES.concept,
    style: SCENE_STYLE,
  },
  vocabulary: {
    width: 512,
    height: 512,
    model: FAL_MODELS.recraftV3,
    directive: DIRECTIVES.vocabulary,
    style: VOCAB_STYLE,
  },
  activity: {
    width: 1024,
    height: 576,
    model: FAL_MODELS.recraftV3,
    directive: DIRECTIVES.activity,
    style: SCENE_STYLE,
  },
  realWorld: {
    width: 1024,
    height: 576,
    model: FAL_MODELS.recraftV3,
    directive: DIRECTIVES.realWorld,
    style: SCENE_STYLE,
  },
  summary: {
    width: 512,
    height: 512,
    model: FAL_MODELS.recraftV3,
    directive: DIRECTIVES.summary,
    style: SCENE_STYLE,
  },
  default: {
    width: 1024,
    height: 576,
    model: FAL_MODELS.recraftV3,
    directive: DIRECTIVES.default,
    style: SCENE_STYLE,
  },
};
