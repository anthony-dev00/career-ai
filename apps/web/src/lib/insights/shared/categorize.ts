/**
 * Category buckets for raw metrics.
 * Three buckets (plus "none") because human attention reliably tracks 3-4 colors,
 * not 100 numerical values. Every numerical metric in the app should pass through
 * this layer before reaching a student.
 */
export type Category = "strong" | "watch" | "focus" | "none";

export interface Thresholds {
  /** value at-or-above which we call it "strong" */
  strong: number;
  /** value at-or-above which we call it "watch" (below strong) */
  watch: number;
}

/**
 * Default 0-100 score thresholds. Most overall / dimension scores use this.
 */
export const SCORE_THRESHOLDS: Thresholds = { strong: 70, watch: 45 };

/**
 * Categorize a value (typically 0-100). Higher = better.
 */
export function categorize(
  value: number | null | undefined,
  thresholds: Thresholds = SCORE_THRESHOLDS,
): Category {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "none";
  }
  if (value >= thresholds.strong) return "strong";
  if (value >= thresholds.watch) return "watch";
  return "focus";
}

/**
 * Three-band classifier for metrics where being IN a target range is "strong",
 * being close is "watch", and being far is "focus". Used for pace (WPM),
 * loudness (LUFS), filler rate, etc. — anywhere you have a target with a band.
 */
export interface BandThresholds {
  /** comfortable target zone min */
  min: number;
  /** comfortable target zone max */
  max: number;
  /** ± distance from band that's still "watch"; outside that = "focus" */
  watchTolerance: number;
}

export type BandCategory = "in-band" | "near-band-low" | "near-band-high" | "far-low" | "far-high" | "none";

export function categorizeBand(
  value: number | null | undefined,
  band: BandThresholds,
): BandCategory {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "none";
  }
  if (value >= band.min && value <= band.max) return "in-band";
  if (value < band.min) {
    return value >= band.min - band.watchTolerance ? "near-band-low" : "far-low";
  }
  return value <= band.max + band.watchTolerance ? "near-band-high" : "far-high";
}

/**
 * Collapse a band category to a simple strong/watch/focus tone for visuals.
 */
export function bandToCategory(band: BandCategory): Category {
  switch (band) {
    case "in-band":
      return "strong";
    case "near-band-low":
    case "near-band-high":
      return "watch";
    case "far-low":
    case "far-high":
      return "focus";
    default:
      return "none";
  }
}

/**
 * Two-band classifier for metrics where LOWER is better (with a target ceiling).
 * E.g. fillers per minute, redundancy ratio. Below target = strong.
 */
export interface CeilingThresholds {
  /** at-or-below = strong */
  target: number;
  /** at-or-below = watch (above this = focus) */
  ceiling: number;
}

export function categorizeCeiling(
  value: number | null | undefined,
  thresholds: CeilingThresholds,
): Category {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "none";
  }
  if (value <= thresholds.target) return "strong";
  if (value <= thresholds.ceiling) return "watch";
  return "focus";
}
