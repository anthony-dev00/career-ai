import { FAL_MODELS, type ImagePresetTable } from "../types";

/**
 * Image types produced by the work-simulation generator.
 *
 * - `description` → wide hero embedded in the textbook-chapter scene
 * - `choice`      → small thumbnail per option in a choice-stage card
 * - `classify`    → small thumbnail per draggable item in a sorting exercise
 * - `cover`       → session-level banner (panoramic career-field hero)
 * - `default`     → fallback when the caller has no specific type
 */
export type WorkSimulationImageType =
  | "description"
  | "choice"
  | "classify"
  | "cover"
  | "default";

/**
 * Per-scene composition directives. Inserted between the shared style
 * prefix and the enriched scene description to shape framing and
 * subject density for each scene type.
 */
const DIRECTIVES: Record<WorkSimulationImageType, string> = {
  description: [
    "Wide establishing shot composition. Show the environment",
    "and a character actively performing a task. Include 2-3 specific",
    "contextual objects/tools relevant to the action. Convey a sense",
    'of "this is what the work looks like." Eye-level perspective,',
    "slight warmth in lighting.",
  ].join(" "),
  choice: [
    "Focused single-object or single-concept composition.",
    "The image must clearly represent ONE distinct option among",
    "alternatives. Iconic, immediately recognizable at small size.",
    "Centered subject, generous padding, works as a card thumbnail.",
    "Each option image must feel visually distinct from siblings.",
  ].join(" "),
  classify: [
    "Category-representative composition. Show a symbolic",
    "or literal representation of a category or grouping. Should",
    'feel like a "label" for a bucket — clear, sortable, distinct.',
    "Bold shapes, high contrast between subject and background.",
    "Works at small size in a grid layout.",
  ].join(" "),
  cover: [
    "Hero banner composition. Panoramic, aspirational feel.",
    "Show the career field or workplace environment from a slight",
    "bird's-eye angle. Multiple elements suggesting the breadth",
    'of the role. Evokes "this is the world you\'re entering."',
    "Cinematic framing with clear focal point.",
  ].join(" "),
  default: [
    "Balanced mid-shot composition with a single clear subject.",
    "Neutral framing suitable for general-purpose illustration.",
  ].join(" "),
};

/**
 * Preset table for work-simulation scene images.
 *
 * Mixes Krea (quality) and Schnell (speed) intentionally — description
 * and cover shots are learner-facing hero content, while choice and
 * classify thumbnails render at small sizes where Schnell's faster
 * throughput is the right trade-off.
 */
export const WORK_SIMULATION_IMAGE_PRESETS: ImagePresetTable<WorkSimulationImageType> =
  {
    description: {
      width: 1024,
      height: 576,
      model: FAL_MODELS.krea,
      directive: DIRECTIVES.description,
    },
    choice: {
      width: 512,
      height: 512,
      model: FAL_MODELS.schnell,
      directive: DIRECTIVES.choice,
    },
    classify: {
      width: 512,
      height: 512,
      model: FAL_MODELS.schnell,
      directive: DIRECTIVES.classify,
    },
    cover: {
      width: 1024,
      height: 576,
      // Krea (not Schnell) — the cover is the full-bleed session banner,
      // the most prominent visual on the career screen. The docstring
      // above calls it hero content; match that by using the higher-
      // fidelity model.
      model: FAL_MODELS.krea,
      directive: DIRECTIVES.cover,
    },
    default: {
      width: 512,
      height: 512,
      model: FAL_MODELS.schnell,
      directive: DIRECTIVES.default,
    },
  };
