import {
  ScorecardItem,
  ConfidenceMapping,
  ChartDataPoint,
  AnalysisResult,
  FinalResult,
  Functional,
} from "@/types/speech-analysis";

// Confidence mapping configuration
export const CONFIDENCE_MAPPINGS: ConfidenceMapping[] = [
  { level: "high", emoji: "🟢", threshold: 0.8, color: "hsl(var(--success))" },
  {
    level: "medium",
    emoji: "🟡",
    threshold: 0.6,
    color: "hsl(var(--warning))",
  },
  {
    level: "low",
    emoji: "🟠",
    threshold: 0.4,
    color: "hsl(var(--destructive))",
  },
  {
    level: "very-low",
    emoji: "🔴",
    threshold: 0,
    color: "hsl(var(--destructive))",
  },
];

// Score mapping configuration
export const SCORE_MAPPINGS = [
  { min: 85, emoji: "🟢", color: "hsl(var(--success))", label: "Excellent" },
  { min: 70, emoji: "🟡", color: "hsl(var(--warning))", label: "Good" },
  { min: 55, emoji: "🟠", color: "hsl(var(--destructive))", label: "Fair" },
  {
    min: 0,
    emoji: "🔴",
    color: "hsl(var(--destructive))",
    label: "Needs Work",
  },
];

/**
 * Get confidence level and emoji for a confidence score
 */
export function getConfidenceLevel(confidence: number): ConfidenceMapping {
  for (const mapping of CONFIDENCE_MAPPINGS) {
    if (confidence >= mapping.threshold) {
      return mapping;
    }
  }
  return CONFIDENCE_MAPPINGS[CONFIDENCE_MAPPINGS.length - 1];
}

/**
 * Get score emoji and styling for a numerical score
 */
export function getScoreEmoji(score: number) {
  for (const mapping of SCORE_MAPPINGS) {
    if (score >= mapping.min) {
      return mapping;
    }
  }
  return SCORE_MAPPINGS[SCORE_MAPPINGS.length - 1];
}

/**
 * Convert scorecard items to chart data
 */
export function scorecardToChartData(
  scorecard: ScorecardItem[]
): ChartDataPoint[] {
  return scorecard.map((item) => ({
    name: item.name,
    value: item.score,
    color: getScoreEmoji(item.score).color,
  }));
}

/**
 * Extract key metrics for overview charts
 */
export function extractKeyMetrics(result: AnalysisResult) {
  const metrics: Record<string, number> = {};

  // Pace metrics
  if (result.wpm) {
    metrics.pace = result.wpm;
  }

  // Loudness metrics
  if (result.loudness?.lufs_integrated) {
    metrics.loudness = Math.abs(result.loudness.lufs_integrated);
  }

  // Voice metrics from OpenSmile
  if (result.opensmile_summary) {
    const opensmile = result.opensmile_summary;
    metrics.pitch_variation = opensmile.pitch_semitone_range;
    metrics.voiced_ratio = opensmile.voiced_ratio * 100;
    metrics.spectral_flux = opensmile.spectral_flux_mean;
  }

  // Filler metrics
  if (result.fillers_llm) {
    metrics.filler_rate = result.fillers_llm.rate_per_min;
  }

  return metrics;
}

/**
 * Calculate overall score from scorecard
 */
export function calculateOverallScore(scorecard: ScorecardItem[]): number {
  if (!scorecard.length) return 0;
  const total = scorecard.reduce((sum, item) => sum + item.score, 0);
  return Math.round(total / scorecard.length);
}

/**
 * Format duration in seconds to readable format
 */
export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/**
 * Format timestamp for display
 */
export function formatTimestamp(timestamp: string | number): string {
  const date = new Date(timestamp);
  return date.toLocaleString();
}

/**
 * Process functionals data for charts
 */
export function processFunctionalsForChart(
  functionals: Functional[],
  filterPattern?: string
): ChartDataPoint[] {
  let filtered = functionals;

  if (filterPattern) {
    filtered = functionals.filter((f) =>
      f.name.toLowerCase().includes(filterPattern.toLowerCase())
    );
  }

  return filtered.map((functional) => ({
    name: functional.name
      .replace(/_/g, " ")
      .replace(/sma3nz?/gi, "")
      .trim(),
    value: Math.abs(functional.value), // Use absolute values for better visualization
    color: `hsl(${Math.abs(functional.value * 137.5) % 360}, 70%, 50%)`, // Generate colors
  }));
}

/**
 * Get severity color for issues
 */
export function getSeverityColor(severity: "high" | "medium" | "low"): string {
  switch (severity) {
    case "high":
      return "hsl(var(--destructive))";
    case "medium":
      return "hsl(var(--warning))";
    case "low":
      return "hsl(var(--muted-foreground))";
    default:
      return "hsl(var(--muted-foreground))";
  }
}

/**
 * Process VAD segments for timeline visualization
 */
export function processVadSegments(
  segments: { start: number; end: number; duration: number }[]
) {
  return segments.map((segment, index) => ({
    name: `Segment ${index + 1}`,
    start: segment.start,
    end: segment.end,
    duration: segment.duration,
    value: segment.duration,
  }));
}

/**
 * Persist a live Deepgram token for a speech session in sessionStorage
 */
export function persistLiveToken(sessionId: string, token: string, expiresAt?: string) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(`speech-live-token:${sessionId}`, token);
  if (expiresAt) {
    window.sessionStorage.setItem(`speech-live-token-exp:${sessionId}`, expiresAt);
  } else {
    window.sessionStorage.removeItem(`speech-live-token-exp:${sessionId}`);
  }
}

/**
 * Determine if analysis is complete
 */
export function isAnalysisComplete(data: unknown): data is { result: FinalResult } {
  if (!data || typeof data !== "object") {
    return false;
  }

  const record = data as { stage?: unknown; result?: unknown };
  if (record.stage !== "completed" || !record.result) {
    return false;
  }

  const result = record.result as { scorecard?: unknown; summary?: unknown };
  return Array.isArray(result.scorecard) && typeof result.summary === "string";
}

/**
 * Extract transcript words from analysis result (placeholder for future transcript data)
 */
export function extractTranscriptWords(): Array<{
  word: string;
  confidence: number;
  start: number;
  end: number;
  is_final: boolean;
}> {
  // This would be populated when transcript data is available
  // For now, return empty array as transcript processing is separate
  return [];
}
