/**
 * Central target tables for every metric the app interprets.
 * One opinion in one place. Tweak here to retune coaching thresholds globally.
 *
 * Targets are calibrated for grade 6-12 student speakers / candidates,
 * NOT broadcast professionals. Bands are intentionally generous to encourage,
 * not discourage.
 */

import type { BandThresholds, CeilingThresholds } from "./categorize";

/* ─── Speech ─── */

/**
 * Comfortable speaking pace in words-per-minute.
 * Conversational baseline ~140, presentation baseline ~120-160.
 */
export const PACE_WPM: BandThresholds = {
  min: 120,
  max: 165,
  watchTolerance: 25,
};

/**
 * Filler words per minute. Under 3 is great, 3-8 is normal, 8+ noticeable.
 */
export const FILLER_RATE_PER_MIN: CeilingThresholds = {
  target: 3,
  ceiling: 8,
};

/**
 * Integrated loudness in LUFS.
 * Spoken voice over a typical mic sits around -16 to -18 LUFS.
 * Below -22 = too quiet, above -12 = too loud / clipping risk.
 */
export const LOUDNESS_LUFS: BandThresholds = {
  min: -22,
  max: -12,
  watchTolerance: 4,
};

/**
 * Pitch range in semitones. A monotone delivery has <3 semitones range.
 * Engaged speakers tend to use 4-12 semitones.
 */
export const PITCH_RANGE_SEMITONES: BandThresholds = {
  min: 4,
  max: 14,
  watchTolerance: 2,
};

/**
 * Voiced ratio (fraction of frames with detectable voicing).
 * High = continuous speech (also = no pauses, which is fine but tiring).
 * Low = lots of silence (might be hesitation or breath).
 */
export const VOICED_RATIO: BandThresholds = {
  min: 0.6,
  max: 0.9,
  watchTolerance: 0.05,
};

/**
 * Mic clipping ratio. Anything above 1% suggests the user spoke too loud or too
 * close to the mic — audio quality is compromised.
 */
export const CLIPPING_RATIO: CeilingThresholds = {
  target: 0.005,
  ceiling: 0.02,
};

/* ─── Interview ─── */

/**
 * Per-answer character length. Too short = sparse content, too long = rambling.
 * Roughly: 200-1200 chars ≈ 30 seconds to 2 minutes of speech.
 */
export const ANSWER_CHAR_BAND: BandThresholds = {
  min: 200,
  max: 1200,
  watchTolerance: 200,
};

/**
 * Talk ratio in interview = % of conversation that's the user (vs AI).
 * Below 40% = student is too passive, above 75% = monopolising.
 */
export const TALK_RATIO_PCT: BandThresholds = {
  min: 40,
  max: 75,
  watchTolerance: 10,
};

/* ─── CV ─── */

/**
 * % of bullets that include a number (impact density). Higher = more concrete.
 */
export const QUANTIFIED_BULLET_RATIO: BandThresholds = {
  min: 0.6,
  max: 1.0,
  watchTolerance: 0.2,
};

/**
 * Action verb diversity (0-1). Higher = more variety of verbs.
 */
export const VERB_DIVERSITY: BandThresholds = {
  min: 0.6,
  max: 1.0,
  watchTolerance: 0.15,
};

/**
 * Flesch-Kincaid grade equivalent for resume body. Aim grade 6-8 for scannability.
 */
export const READABILITY_GRADE: BandThresholds = {
  min: 6,
  max: 9,
  watchTolerance: 2,
};
