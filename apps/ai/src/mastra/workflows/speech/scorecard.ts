import type { FeaturesPayload, CoachReport } from "./schemas";

export interface MetricDetail {
  key: string;
  label: string;
  value?: number | null;
  unit?: string | null;
  target?: string | null;
  status?: string | null;
  description?: string | null;
  display_value?: string | null;
}

export interface ScoreDimension {
  key: string;
  label: string;
  score: number;
  grade: string;
  rationale?: string | null;
  metrics: MetricDetail[];
}

// ---------------------------------------------------------------------------
// Scoring helpers
// ---------------------------------------------------------------------------

function scoreInRange(
  value: number | null | undefined,
  lower: number,
  upper: number,
  tolerance: number,
): number | null {
  if (value == null) return null;
  if (value >= lower && value <= upper) return 100;
  const delta = value < lower ? lower - value : value - upper;
  return Math.max(0, 100 * (1 - Math.min(1, tolerance > 0 ? delta / tolerance : 1)));
}

function scoreWithCeiling(
  value: number | null | undefined,
  ceiling: number,
  tolerance: number,
): number | null {
  if (value == null) return null;
  if (value <= ceiling) return 100;
  return Math.max(0, 100 * (1 - Math.min(1, tolerance > 0 ? (value - ceiling) / tolerance : 1)));
}

function scoreWithFloor(
  value: number | null | undefined,
  floor: number,
  tolerance: number,
): number | null {
  if (value == null) return null;
  if (value >= floor) return 100;
  return Math.max(0, 100 * (1 - Math.min(1, tolerance > 0 ? (floor - value) / tolerance : 1)));
}

function gradeForScore(score: number): string {
  if (score >= 97) return "A+";
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

function statusForScore(score: number): string {
  if (score >= 80) return "good";
  if (score >= 60) return "warn";
  return "risk";
}

function slugify(value: string): string {
  return value.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
}

// ---------------------------------------------------------------------------
// Duration helpers
// ---------------------------------------------------------------------------

function durationFromWords(words: Array<Record<string, unknown>>): number | null {
  if (!words.length) return null;
  const start = words[0].start as number | undefined;
  const end = words[words.length - 1].end as number | undefined;
  if (start == null || end == null) return null;
  return end - start;
}

function resolveDuration(
  features: FeaturesPayload | null | undefined,
  durationSeconds: number | null | undefined,
  words?: Array<Record<string, unknown>>,
): number | null {
  const candidates: Array<number | null | undefined> = [
    features?.opensmile?.duration_s,
    features?.librosa?.duration_s,
    durationSeconds,
    words ? durationFromWords(words) : null,
  ];
  for (const c of candidates) {
    if (c != null && c > 0) return c;
  }
  return null;
}

function estimateWpm(
  words: Array<Record<string, unknown>>,
  durationSeconds: number | null | undefined,
): number | null {
  if (!words.length) return null;
  const duration = durationSeconds ?? durationFromWords(words);
  if (!duration || duration <= 0) return null;
  return (words.length / duration) * 60;
}

const FILLER_WORDS = new Set([
  "um", "uh", "uhh", "umm", "erm", "er", "hmm",
  "like", "actually", "basically", "literally",
  "youknow", "you-know", "sorta", "kinda",
  "so", "well",
]);

function countFillerWords(words: Array<Record<string, unknown>>): number {
  return words.filter((w) =>
    FILLER_WORDS.has(String(w.word ?? "").trim().toLowerCase().replace(/\s/g, "")),
  ).length;
}

// ---------------------------------------------------------------------------
// Dimension builders
// ---------------------------------------------------------------------------

function paceDimension(
  words: Array<Record<string, unknown>>,
  features: FeaturesPayload | null | undefined,
  durationSeconds: number | null | undefined,
  coachItem: CoachReport["scorecard"][number] | undefined,
): ScoreDimension | null {
  const wpm = features?.wpm && features.wpm > 0
    ? features.wpm
    : estimateWpm(words, durationSeconds);
  if (!wpm || wpm <= 0) return null;

  const score = scoreInRange(wpm, 135, 175, 80);
  if (score == null) return null;

  let rationale = `Pace averaged ${Math.round(wpm)} words per minute (target 135–175).`;
  if (coachItem?.rationale) rationale += ` ${coachItem.rationale}`;

  return {
    key: "pace",
    label: "Pace",
    score,
    grade: gradeForScore(score),
    rationale,
    metrics: [{
      key: "wpm",
      label: "Words per minute",
      value: Math.round(wpm * 100) / 100,
      display_value: `${Math.round(wpm)} wpm`,
      unit: "wpm",
      target: "135–175 wpm",
      status: statusForScore(score),
    }],
  };
}

function pauseDimension(
  features: FeaturesPayload | null | undefined,
  durationSeconds: number | null | undefined,
  coachItem: CoachReport["scorecard"][number] | undefined,
): ScoreDimension | null {
  if (!features) return null;
  const pauses = features.long_pauses ?? [];

  // Zero pauses is a perfect score, not a missing dimension
  if (!pauses.length) {
    const rationale = coachItem?.rationale ?? "No long pauses detected — excellent pacing.";
    return {
      key: "pauses",
      label: "Pauses",
      score: 100,
      grade: gradeForScore(100),
      rationale,
      metrics: [
        { key: "pause_seconds_per_min", label: "Pause load", value: 0, display_value: "0 sec/min", unit: "sec/min", target: "≤ 8 sec/min", status: "good" },
        { key: "pause_count", label: "Detected pauses", value: 0, display_value: "0", description: "Long pauses ≥1.5s" },
      ],
    };
  }

  const duration = resolveDuration(features, durationSeconds);
  if (!duration) return null;

  const pauseSeconds = pauses.reduce((s, p) => s + (p.gap ?? 0), 0);
  const durationMinutes = duration / 60;
  if (durationMinutes <= 0) return null;

  const rate = pauseSeconds / durationMinutes;
  const score = scoreWithCeiling(rate, 8, 12);
  if (score == null) return null;

  let rationale = `Long pauses consumed ${rate.toFixed(1)}s per minute across ${pauses.length} gaps (target ≤8s/min).`;
  if (coachItem?.rationale) rationale += ` ${coachItem.rationale}`;

  return {
    key: "pauses",
    label: "Pauses",
    score,
    grade: gradeForScore(score),
    rationale,
    metrics: [
      { key: "pause_seconds_per_min", label: "Pause load", value: Math.round(rate * 100) / 100, display_value: `${rate.toFixed(1)} sec/min`, unit: "sec/min", target: "≤ 8 sec/min", status: statusForScore(score) },
      { key: "pause_count", label: "Detected pauses", value: pauses.length, display_value: String(pauses.length), description: "Long pauses ≥1.5s" },
    ],
  };
}

function fillerDimension(
  words: Array<Record<string, unknown>>,
  features: FeaturesPayload | null | undefined,
  durationSeconds: number | null | undefined,
  coachItem: CoachReport["scorecard"][number] | undefined,
): ScoreDimension | null {
  if (!words.length) return null;
  const duration = resolveDuration(features, durationSeconds, words);
  if (!duration || duration <= 0) return null;

  const durationMinutes = duration / 60;
  const fillerCount = countFillerWords(words);
  const rate = fillerCount / durationMinutes;
  const score = scoreWithCeiling(rate, 3, 5);
  if (score == null) return null;

  let rationale = `Detected ${fillerCount} filler words (${rate.toFixed(1)} per minute, goal ≤3).`;
  if (coachItem?.rationale) rationale += ` ${coachItem.rationale}`;

  return {
    key: "fillers",
    label: "Filler control",
    score,
    grade: gradeForScore(score),
    rationale,
    metrics: [
      { key: "filler_rate", label: "Rate", value: Math.round(rate * 100) / 100, display_value: `${rate.toFixed(1)} per min`, unit: "per min", target: "≤ 3 per min", status: statusForScore(score) },
      { key: "filler_count", label: "Count", value: fillerCount, display_value: String(fillerCount) },
    ],
  };
}

function loudnessDimension(
  features: FeaturesPayload | null | undefined,
  coachItem: CoachReport["scorecard"][number] | undefined,
): ScoreDimension | null {
  if (!features) return null;
  const loudness = features.loudness?.lufs_integrated
    ?? features.opensmile?.loudness_mean
    ?? null;
  if (loudness == null) return null;

  const score = scoreInRange(loudness, -20.5, -16.5, 6);
  if (score == null) return null;

  let rationale = `Average loudness measured ${loudness.toFixed(1)} LUFS, ideal range is roughly −20 to −16.`;
  if (coachItem?.rationale) rationale += ` ${coachItem.rationale}`;

  const metrics: MetricDetail[] = [{
    key: "loudness",
    label: "Integrated loudness",
    value: Math.round(loudness * 100) / 100,
    display_value: `${loudness.toFixed(1)} LUFS`,
    unit: "LUFS",
    target: "−20 to −16",
    status: statusForScore(score),
  }];

  if (features.loudness?.loudness_range != null) {
    metrics.push({
      key: "loudness_range",
      label: "Loudness range",
      value: Math.round(features.loudness.loudness_range * 100) / 100,
      display_value: `${features.loudness.loudness_range.toFixed(1)} LU`,
      unit: "LU",
      description: "Dynamics across the conversation",
    });
  }

  return { key: "loudness", label: "Loudness", score, grade: gradeForScore(score), rationale, metrics };
}

function clarityDimension(
  features: FeaturesPayload | null | undefined,
  coachItem: CoachReport["scorecard"][number] | undefined,
): ScoreDimension | null {
  if (!features?.parselmouth) return null;

  const { jitter_local: jitter, shimmer_local: shimmer, hnr_db: hnr } = features.parselmouth;
  const subScores: number[] = [];
  const metrics: MetricDetail[] = [];

  const jitterScore = scoreWithCeiling(jitter, 0.015, 0.02);
  if (jitterScore != null) {
    subScores.push(jitterScore);
    metrics.push({ key: "jitter", label: "Pitch jitter", value: jitter != null ? Math.round(jitter * 1e4) / 1e4 : null, display_value: jitter != null ? `${(jitter * 100).toFixed(2)}%` : null, unit: "fraction", target: "≤ 1.5%", status: statusForScore(jitterScore) });
  }

  const shimmerScore = scoreWithCeiling(shimmer, 0.04, 0.05);
  if (shimmerScore != null) {
    subScores.push(shimmerScore);
    metrics.push({ key: "shimmer", label: "Amplitude shimmer", value: shimmer != null ? Math.round(shimmer * 1e4) / 1e4 : null, display_value: shimmer != null ? `${(shimmer * 100).toFixed(2)}%` : null, unit: "fraction", target: "≤ 4%", status: statusForScore(shimmerScore) });
  }

  const hnrScore = scoreWithFloor(hnr, 15, 12);
  if (hnrScore != null) {
    subScores.push(hnrScore);
    metrics.push({ key: "hnr", label: "Voice clarity (HNR)", value: hnr != null ? Math.round(hnr * 100) / 100 : null, display_value: hnr != null ? `${hnr.toFixed(1)} dB` : null, unit: "dB", target: "≥ 15 dB", status: statusForScore(hnrScore) });
  }

  if (!subScores.length) return null;

  const score = subScores.reduce((a, b) => a + b, 0) / subScores.length;
  let rationale = "Voice quality metrics stay within healthy ranges.";
  if (coachItem?.rationale) rationale += ` ${coachItem.rationale}`;

  return { key: "clarity", label: "Clarity", score, grade: gradeForScore(score), rationale, metrics };
}

function varietyDimension(
  features: FeaturesPayload | null | undefined,
  coachItem: CoachReport["scorecard"][number] | undefined,
): ScoreDimension | null {
  if (!features) return null;
  const pitchRange = features.opensmile?.pitch_semitone_range
    ?? features.librosa?.pitch_semitone_range
    ?? null;
  if (pitchRange == null) return null;

  const score = scoreWithFloor(pitchRange, 4, 6);
  if (score == null) return null;

  let rationale = `Pitch range covered ${pitchRange.toFixed(1)} semitones (target ≥4 for expressive variation).`;
  if (coachItem?.rationale) rationale += ` ${coachItem.rationale}`;

  return {
    key: "variety",
    label: "Vocal variety",
    score,
    grade: gradeForScore(score),
    rationale,
    metrics: [{
      key: "pitch_range",
      label: "Pitch range",
      value: Math.round(pitchRange * 100) / 100,
      display_value: `${pitchRange.toFixed(1)} semitones`,
      unit: "semitones",
      target: "≥ 4",
      status: statusForScore(score),
    }],
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function buildEnhancedScorecard(
  words: Array<Record<string, unknown>>,
  features: FeaturesPayload | null | undefined,
  durationSeconds: number | null | undefined,
  coachReport: CoachReport | null | undefined,
): ScoreDimension[] {
  const coachLookup = Object.fromEntries(
    (coachReport?.scorecard ?? [])
      .filter((item) => item.name)
      .map((item, idx) => [slugify(item.name ?? `dimension-${idx}`), item]),
  );

  const computed: Array<ScoreDimension | null> = [
    paceDimension(words, features, durationSeconds, coachLookup["pace"]),
    pauseDimension(features, durationSeconds, coachLookup["pauses"]),
    fillerDimension(words, features, durationSeconds, coachLookup["fillers"]),
    loudnessDimension(features, coachLookup["loudness"]),
    clarityDimension(features, coachLookup["clarity"]),
    varietyDimension(features, coachLookup["variety"]),
  ];

  const result: ScoreDimension[] = computed.filter((d): d is ScoreDimension => d != null);
  const seen = new Set(result.map((d) => d.key));

  // Append any LLM scorecard dimensions not already covered
  for (const item of coachReport?.scorecard ?? []) {
    if (!item.name) continue;
    const key = slugify(item.name);
    if (seen.has(key)) {
      const existing = result.find((d) => d.key === key);
      if (existing && !existing.rationale && item.rationale) existing.rationale = item.rationale;
      continue;
    }
    result.push({
      key,
      label: item.name,
      score: item.score,
      grade: gradeForScore(item.score),
      rationale: item.rationale ?? null,
      metrics: [],
    });
    seen.add(key);
  }

  return result;
}

export function overallScore(dimensions: ScoreDimension[]): number {
  if (!dimensions.length) return 0;
  return dimensions.reduce((s, d) => s + d.score, 0) / dimensions.length;
}
