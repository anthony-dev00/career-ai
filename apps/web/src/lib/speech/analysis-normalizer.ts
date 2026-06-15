/**
 * Speech Analysis Data Normalizer
 * Converts technical metrics into user-friendly insights
 */

import type {
  AnalysisResult,
  FillersLLM,
  Functional,
  Loudness,
  OpenSmileSummary,
  VadSegment,
} from "@/types/speech-analysis";

export interface NormalizedMetrics {
  // Voice Quality
  voiceQuality: {
    loudness: {
      level: "very_quiet" | "quiet" | "good" | "loud" | "very_loud";
      description: string;
      score: number;
    };
    pitch: {
      level: "very_low" | "low" | "good" | "high" | "very_high";
      variety: "monotone" | "limited" | "good" | "varied" | "very_varied";
      description: string;
      score: number;
    };
    clarity: {
      level: "poor" | "fair" | "good" | "excellent";
      description: string;
      score: number;
    };
  };

  // Speaking Patterns
  speakingPatterns: {
    pace: {
      wpm: number;
      level: "very_slow" | "slow" | "good" | "fast" | "very_fast";
      description: string;
      score: number;
    };
    pauses: {
      count: number;
      averageDuration: number;
      level: "too_few" | "few" | "good" | "many" | "too_many";
      description: string;
      score: number;
    };
    fillers: {
      count: number;
      rate: number;
      level: "excellent" | "good" | "fair" | "poor" | "very_poor";
      description: string;
      score: number;
    };
  };

  // Overall Assessment
  overall: {
    confidence: number;
    engagement: number;
    professionalism: number;
    clarity: number;
  };
}

/**
 * Normalize loudness metrics
 */
export function normalizeLoudness(
  lufsIntegrated: number
): NormalizedMetrics["voiceQuality"]["loudness"] {
  // LUFS scale: -23 to -16 is typical for speech
  // Lower values = quieter, Higher values = louder

  let level: NormalizedMetrics["voiceQuality"]["loudness"]["level"];
  let description: string;
  let score: number;

  if (lufsIntegrated < -25) {
    level = "very_quiet";
    description =
      "Your voice is very quiet. Speak up to ensure your audience can hear you clearly.";
    score = 30;
  } else if (lufsIntegrated < -20) {
    level = "quiet";
    description =
      "Your voice is a bit quiet. Try projecting your voice more confidently.";
    score = 60;
  } else if (lufsIntegrated < -16) {
    level = "good";
    description = "Your voice volume is well-balanced and easy to listen to.";
    score = 85;
  } else if (lufsIntegrated < -12) {
    level = "loud";
    description =
      "Your voice is quite loud. Consider moderating your volume slightly.";
    score = 70;
  } else {
    level = "very_loud";
    description =
      "Your voice is very loud. Try speaking more softly to avoid overwhelming your audience.";
    score = 45;
  }

  return { level, description, score };
}

/**
 * Normalize pitch metrics
 */
export function normalizePitch(
  pitchMean: number,
  pitchRange: number
): NormalizedMetrics["voiceQuality"]["pitch"] {
  // Pitch in semitones: typical range 20-40 for speech
  // Range indicates variety: higher = more varied

  let level: NormalizedMetrics["voiceQuality"]["pitch"]["level"];
  let variety: NormalizedMetrics["voiceQuality"]["pitch"]["variety"];
  let description: string;
  let score: number;

  // Determine pitch level
  if (pitchMean < 25) {
    level = "low";
  } else if (pitchMean < 30) {
    level = "good";
  } else if (pitchMean < 35) {
    level = "good";
  } else if (pitchMean < 40) {
    level = "high";
  } else {
    level = "very_high";
  }

  // Determine pitch variety
  if (pitchRange < 10) {
    variety = "monotone";
    description =
      "Your voice sounds monotone. Try varying your pitch to keep listeners engaged.";
    score = 40;
  } else if (pitchRange < 20) {
    variety = "limited";
    description =
      "Your voice has limited variety. Add more expression to make your speech more engaging.";
    score = 60;
  } else if (pitchRange < 35) {
    variety = "good";
    description =
      "Your voice has good variety and expression, making it engaging to listen to.";
    score = 85;
  } else if (pitchRange < 50) {
    variety = "varied";
    description = "Your voice is very expressive with great variety in tone.";
    score = 90;
  } else {
    variety = "very_varied";
    description =
      "Your voice is extremely varied. Make sure the variety serves your message effectively.";
    score = 75;
  }

  return { level, variety, description, score };
}

/**
 * Normalize speaking pace
 */
export function normalizePace(
  wpm: number
): NormalizedMetrics["speakingPatterns"]["pace"] {
  let level: NormalizedMetrics["speakingPatterns"]["pace"]["level"];
  let description: string;
  let score: number;

  if (wpm < 120) {
    level = "very_slow";
    description =
      "You speak very slowly. Consider picking up the pace to maintain audience engagement.";
    score = 50;
  } else if (wpm < 140) {
    level = "slow";
    description =
      "You speak a bit slowly. A slightly faster pace could improve engagement.";
    score = 70;
  } else if (wpm < 170) {
    level = "good";
    description = "Your speaking pace is excellent - clear and easy to follow.";
    score = 90;
  } else if (wpm < 200) {
    level = "fast";
    description =
      "You speak quite fast. Slow down a bit to ensure clarity and comprehension.";
    score = 65;
  } else {
    level = "very_fast";
    description =
      "You speak very fast. Significantly slow down to improve clarity and understanding.";
    score = 40;
  }

  return { wpm, level, description, score };
}

/**
 * Normalize pause patterns
 */
export function normalizePauses(
  vadSegments: VadSegment[]
): NormalizedMetrics["speakingPatterns"]["pauses"] {
  const pauseCount = vadSegments.length - 1; // Pauses between segments
  const totalDuration = vadSegments[vadSegments.length - 1]?.end || 0;
  const averageDuration = totalDuration > 0 ? totalDuration / pauseCount : 0;

  let level: NormalizedMetrics["speakingPatterns"]["pauses"]["level"];
  let description: string;
  let score: number;

  const pausesPerMinute = (pauseCount / totalDuration) * 60;

  if (pausesPerMinute < 2) {
    level = "too_few";
    description =
      "You use very few pauses. Add strategic pauses to help your audience process information.";
    score = 60;
  } else if (pausesPerMinute < 4) {
    level = "few";
    description =
      "You could use a few more pauses to give your audience time to absorb your message.";
    score = 75;
  } else if (pausesPerMinute < 8) {
    level = "good";
    description =
      "You use pauses effectively to structure your speech and aid comprehension.";
    score = 90;
  } else if (pausesPerMinute < 12) {
    level = "many";
    description =
      "You use quite a few pauses. Make sure they enhance rather than interrupt your flow.";
    score = 70;
  } else {
    level = "too_many";
    description =
      "You use too many pauses, which may disrupt the flow of your speech.";
    score = 50;
  }

  return { count: pauseCount, averageDuration, level, description, score };
}

/**
 * Normalize filler words
 */
export function normalizeFillers(
  fillerData: Pick<FillersLLM, "total_count" | "rate_per_min">
): NormalizedMetrics["speakingPatterns"]["fillers"] {
  const { total_count, rate_per_min } = fillerData;

  let level: NormalizedMetrics["speakingPatterns"]["fillers"]["level"];
  let description: string;
  let score: number;

  if (rate_per_min === 0) {
    level = "excellent";
    description =
      "Excellent! You avoided filler words completely, showing great speech fluency.";
    score = 100;
  } else if (rate_per_min < 2) {
    level = "good";
    description =
      "Great job! You used very few filler words, maintaining good speech fluency.";
    score = 90;
  } else if (rate_per_min < 5) {
    level = "fair";
    description =
      'You used some filler words. Practice reducing "um," "uh," and "like" for better fluency.';
    score = 70;
  } else if (rate_per_min < 8) {
    level = "poor";
    description =
      "You used quite a few filler words. Focus on pausing instead of using fillers.";
    score = 50;
  } else {
    level = "very_poor";
    description =
      "You used many filler words. Practice speaking more deliberately with intentional pauses.";
    score = 30;
  }

  return { count: total_count, rate: rate_per_min, level, description, score };
}

/**
 * Calculate voice clarity score
 */
export function calculateClarity(
  hnr: number | null,
  jitter: number | null,
  shimmer: number | null
): NormalizedMetrics["voiceQuality"]["clarity"] {
  // HNR (Harmonics-to-Noise Ratio): higher is better (5-15 typical)
  // Jitter: lower is better (< 0.05 good)
  // Shimmer: lower is better (< 0.5 good)

  let score = 75; // Default score
  let level: NormalizedMetrics["voiceQuality"]["clarity"]["level"] = "good";
  let description = "Your voice clarity is good overall.";

  if (hnr !== null) {
    if (hnr > 12) score += 10;
    else if (hnr > 8) score += 5;
    else if (hnr < 5) score -= 15;
  }

  if (jitter !== null) {
    if (jitter < 0.02) score += 5;
    else if (jitter > 0.05) score -= 10;
  }

  if (shimmer !== null) {
    if (shimmer < 0.3) score += 5;
    else if (shimmer > 0.8) score -= 10;
  }

  score = Math.max(0, Math.min(100, score));

  if (score >= 85) {
    level = "excellent";
    description = "Your voice is very clear and easy to understand.";
  } else if (score >= 70) {
    level = "good";
    description =
      "Your voice clarity is good with minor areas for improvement.";
  } else if (score >= 50) {
    level = "fair";
    description =
      "Your voice clarity could be improved. Focus on articulation and breath support.";
  } else {
    level = "poor";
    description =
      "Your voice clarity needs significant improvement. Consider vocal exercises and practice.";
  }

  return { level, description, score };
}

/**
 * Main function to normalize all analysis data
 */
export function normalizeAnalysisData(analysisData: unknown): NormalizedMetrics {
  const baseData =
    analysisData && typeof analysisData === "object"
      ? (analysisData as Partial<AnalysisResult> & {
          result?: Partial<AnalysisResult>;
        })
      : {};

  const result = (baseData.result ?? baseData) as Partial<AnalysisResult>;

  // Extract technical metrics
  const loudnessData = result.loudness as Loudness | undefined;
  const loudness = loudnessData?.lufs_integrated ?? -20;

  const opensmileData =
    (result.opensmile as OpenSmileSummary | undefined) ??
    (result.opensmile_summary as OpenSmileSummary | undefined);
  const pitchMean = opensmileData?.pitch_semitone_mean ?? 30;
  const pitchRange = opensmileData?.pitch_semitone_range ?? 20;

  const wpm = typeof result.wpm === "number" ? result.wpm : 150;

  const vadSegments: VadSegment[] = Array.isArray(result.vad_segments)
    ? (result.vad_segments as VadSegment[])
    : Array.isArray(result.vad)
    ? (result.vad as VadSegment[])
    : [];

  const fillersSource = result.fillers_llm as FillersLLM | undefined;
  const fillers: Pick<FillersLLM, "total_count" | "rate_per_min"> = {
    total_count: fillersSource?.total_count ?? 0,
    rate_per_min: fillersSource?.rate_per_min ?? 0,
  };

  // Extract voice quality metrics
  const functionals: Functional[] = opensmileData?.functionals ?? [];
  const hnrFunc = functionals.find((f) => f.name.includes("HNRdBACF"));
  const jitterFunc = functionals.find((f) =>
    f.name.includes("jitterLocal")
  );
  const shimmerFunc = functionals.find((f) =>
    f.name.includes("shimmerLocal")
  );

  const hnr = hnrFunc?.value ?? null;
  const jitter = jitterFunc?.value ?? null;
  const shimmer = shimmerFunc?.value ?? null;

  const normalizedLoudness = normalizeLoudness(loudness);
  const normalizedPitch = normalizePitch(pitchMean, pitchRange);
  const normalizedPauses = normalizePauses(vadSegments);
  const normalizedFillers = normalizeFillers(fillers);
  const normalizedPace = normalizePace(wpm);
  const clarity = calculateClarity(hnr, jitter, shimmer);

  return {
    voiceQuality: {
      loudness: normalizedLoudness,
      pitch: normalizedPitch,
      clarity,
    },
    speakingPatterns: {
      pace: normalizedPace,
      pauses: normalizedPauses,
      fillers: normalizedFillers,
    },
    overall: {
      confidence: Math.round(
        (normalizedLoudness.score + normalizedPitch.score) / 2
      ),
      engagement: Math.round(
        (normalizedPace.score + normalizedPauses.score) / 2
      ),
      professionalism: Math.round(
        (normalizedFillers.score + normalizedPauses.score) / 2
      ),
      clarity: clarity.score,
    },
  };
}
