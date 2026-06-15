import { logger } from "@/lib/logger";

const BACKEND_BASE =
  process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000";

export type ScoreMetricStatus = "good" | "warn" | "risk";

export interface ScoreMetricDetail {
  key: string;
  label: string;
  value?: number;
  unit?: string;
  target?: string;
  status?: ScoreMetricStatus;
  description?: string;
  displayValue?: string;
}

export interface ScoreDimension {
  key: string;
  label: string;
  score: number;
  grade?: string;
  rationale?: string | null;
  metrics?: ScoreMetricDetail[];
}

export interface CoachIssue {
  dimension?: string;
  what_happened?: string;
  when?: string;
  why_it_matters?: string;
  how_to_fix?: string;
  drill?: string;
  severity?: string;
}

export interface CoachScoreItem {
  name: string;
  score: number;
  rationale?: string | null;
}

export interface CoachReport {
  summary: string;
  scorecard: CoachScoreItem[];
  issues: CoachIssue[];
  top_moments?: Array<{ start: number; end: number; note: string }>;
  rewrites?: Array<{ start: number; end: number; original: string; improved: string }>;
  drills?: string[];
  targets?: Record<string, unknown>;
}

export interface InteractionAudioAnalysis {
  overallScore: number;
  summary: string;
  scorecard: ScoreDimension[];
  report: CoachReport;
}

interface AnalyzeParams {
  audioKeys?: string[];
  audioUrls?: string[];
  sceneId: string;
  sessionId: string;
}

function decodeAudioKeyFromUrl(url: string): string | null {
  if (!url) return null;
  const proxyMatch = url.match(/\/api\/simulations\/interactions\/audio\/([^/?#]+)/);
  if (proxyMatch?.[1]) {
    try {
      return Buffer.from(proxyMatch[1], "base64url").toString("utf-8");
    } catch {
      /* ignore */
    }
  }
  try {
    const parsed = new URL(url);
    return parsed.pathname.replace(/^\/+/, "");
  } catch {
    return null;
  }
}

export async function analyzeInteractionAudio(
  params: AnalyzeParams,
): Promise<InteractionAudioAnalysis> {
  const normalizedAudioKeys = (params.audioKeys ?? [])
    .map((key) => key.trim())
    .filter(Boolean);

  if (params.audioUrls?.length) {
    params.audioUrls.forEach((url) => {
      const decoded = decodeAudioKeyFromUrl(url);
      if (decoded) {
        normalizedAudioKeys.push(decoded);
      }
    });
  }

  if (!normalizedAudioKeys.length) {
    throw new Error("No audio references provided for analysis.");
  }

  const response = await fetch(`${BACKEND_BASE}/sound/analyze`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-secret": process.env.INTERNAL_SECRET ?? "",
    },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      audio_keys: normalizedAudioKeys,
      preferences: {
        scene_id: params.sceneId,
        session_id: params.sessionId,
      },
    }),
  });

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error(
        "Audio scoring is rate-limited. Please retry in a moment.",
      );
    }
    let reason = "Failed to analyze interaction audio.";
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload?.detail) {
        reason = payload.detail;
      }
    } catch {
      // ignore
    }
    throw new Error(reason);
  }

  const data = (await response.json()) as {
    overall_score: number;
    summary: string;
    scorecard: ScoreDimensionResponse[];
    report: CoachReport;
  };
  logger.debug({ data }, "[sound] /sound/analyze response");

  const scorecard = Array.isArray(data.scorecard)
    ? data.scorecard.map(mapScoreDimension)
    : [];

  return {
    overallScore: data.overall_score ?? 0,
    summary: data.summary ?? "",
    scorecard,
    report: data.report,
  };
}

interface ScoreMetricDetailResponse {
  key: string;
  label: string;
  value?: number;
  unit?: string | null;
  target?: string | null;
  status?: ScoreMetricStatus | null;
  description?: string | null;
  display_value?: string | null;
}

interface ScoreDimensionResponse {
  key: string;
  label: string;
  score: number;
  grade?: string | null;
  rationale?: string | null;
  metrics?: ScoreMetricDetailResponse[] | null;
}

function mapScoreDimension(raw: ScoreDimensionResponse): ScoreDimension {
  return {
    key: raw.key,
    label: raw.label,
    score: raw.score ?? 0,
    grade: raw.grade ?? undefined,
    rationale: raw.rationale ?? undefined,
    metrics: Array.isArray(raw.metrics)
      ? raw.metrics.map(mapMetricDetail)
      : [],
  };
}

function mapMetricDetail(raw: ScoreMetricDetailResponse): ScoreMetricDetail {
  return {
    key: raw.key,
    label: raw.label,
    value: raw.value ?? undefined,
    unit: raw.unit ?? undefined,
    target: raw.target ?? undefined,
    status: raw.status ?? undefined,
    description: raw.description ?? undefined,
    displayValue: raw.display_value ?? undefined,
  };
}
