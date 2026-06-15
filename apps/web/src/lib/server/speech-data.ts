/**
 * Server-side speech analysis data fetching with Prisma
 * Used for SSR in Next.js pages
 */

import { prisma, type Prisma } from "@thorneai/db";
import {
  HistoryEntry,
  FinalResult,
  AnalysisResult,
  ScorecardItem,
  TranscriptWord,
} from "@/types/speech-analysis";
import { getServerSession } from "@/lib/auth/server";

const defaultFinalResult: FinalResult = {
  summary: "Analysis not available",
  scorecard: [],
  issues: [],
  top_moments: [],
  rewrites: [],
  drills: [],
  targets: {
    pace_wpm: 150,
    filler_rate_per_min: 0,
    loudness_lufs: -16,
  },
};

const mergeFinalResult = (value: unknown): FinalResult => {
  if (!value || typeof value !== "object") {
    return { ...defaultFinalResult };
  }

  const record = value as Record<string, unknown>;
  const nestedResult =
    record.result && typeof record.result === "object"
      ? (record.result as Partial<FinalResult>)
      : null;
  const candidate = (nestedResult ?? record) as Partial<FinalResult>;

  const drills = Array.isArray(candidate.drills)
    ? candidate.drills.filter((item): item is string => typeof item === "string")
    : defaultFinalResult.drills;

  const targets = candidate.targets && typeof candidate.targets === "object"
    ? {
        pace_wpm:
          typeof candidate.targets.pace_wpm === "number"
            ? candidate.targets.pace_wpm
            : defaultFinalResult.targets.pace_wpm,
        filler_rate_per_min:
          typeof candidate.targets.filler_rate_per_min === "number"
            ? candidate.targets.filler_rate_per_min
            : defaultFinalResult.targets.filler_rate_per_min,
        loudness_lufs:
          typeof candidate.targets.loudness_lufs === "number"
            ? candidate.targets.loudness_lufs
            : defaultFinalResult.targets.loudness_lufs,
      }
    : defaultFinalResult.targets;

  return {
    summary:
      typeof candidate.summary === "string"
        ? candidate.summary
        : defaultFinalResult.summary,
    scorecard: Array.isArray(candidate.scorecard)
      ? (candidate.scorecard as ScorecardItem[])
      : defaultFinalResult.scorecard,
    issues: Array.isArray(candidate.issues)
      ? candidate.issues
      : defaultFinalResult.issues,
    top_moments: Array.isArray(candidate.top_moments)
      ? candidate.top_moments
      : defaultFinalResult.top_moments,
    rewrites: Array.isArray(candidate.rewrites)
      ? candidate.rewrites
      : defaultFinalResult.rewrites,
    drills,
    targets,
  };
};

const toAnalysisResult = (value: unknown): AnalysisResult => {
  if (!value || typeof value !== "object") {
    return {};
  }

  const container = value as Record<string, unknown>;
  const record =
    container.analysisResult && typeof container.analysisResult === "object"
      ? (container.analysisResult as Record<string, unknown>)
      : container;
  const result: AnalysisResult = {};

  if (typeof record.wpm === "number") {
    result.wpm = record.wpm;
  }
  if (Array.isArray(record.filler_bursts)) {
    result.filler_bursts = record.filler_bursts as AnalysisResult["filler_bursts"];
  }
  if (Array.isArray(record.long_pauses)) {
    result.long_pauses = record.long_pauses as AnalysisResult["long_pauses"];
  }
  if (Array.isArray(record.vad_segments)) {
    result.vad_segments = record.vad_segments as AnalysisResult["vad_segments"];
  } else if (Array.isArray(record.vad)) {
    result.vad_segments = record.vad as AnalysisResult["vad_segments"];
  }
  if (record.loudness && typeof record.loudness === "object") {
    result.loudness = record.loudness as AnalysisResult["loudness"];
  }
  if (record.opensmile && typeof record.opensmile === "object") {
    result.opensmile = record.opensmile as AnalysisResult["opensmile"];
  }
  if (record.opensmile_summary && typeof record.opensmile_summary === "object") {
    result.opensmile_summary = record.opensmile_summary as AnalysisResult["opensmile_summary"];
  } else if (result.opensmile) {
    // The Mastra workflow persists Python's FeaturesPayload verbatim, which uses
    // `opensmile` (the AudioFeatureSummary). UI components read `opensmile_summary`.
    // Mirror the field so both readers see the same data.
    result.opensmile_summary = result.opensmile;
  }
  if (record.librosa && typeof record.librosa === "object") {
    result.librosa = record.librosa as AnalysisResult["librosa"];
  }
  if (record.librosa_summary && typeof record.librosa_summary === "object") {
    result.librosa_summary = record.librosa_summary as AnalysisResult["librosa_summary"];
  } else if (result.librosa) {
    result.librosa_summary = result.librosa;
  }
  if (record.parselmouth && typeof record.parselmouth === "object") {
    result.parselmouth = record.parselmouth as AnalysisResult["parselmouth"];
  }
  if (record.fillers_llm && typeof record.fillers_llm === "object") {
    result.fillers_llm = record.fillers_llm as AnalysisResult["fillers_llm"];
  }
  if (record.structure && typeof record.structure === "object") {
    result.structure = record.structure as AnalysisResult["structure"];
  }

  return result;
};

const toTranscript = (value: unknown): TranscriptWord[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((entry): entry is TranscriptWord => {
      if (!entry || typeof entry !== "object") {
        return false;
      }
      const wordEntry = entry as Record<string, unknown>;
      return (
        typeof wordEntry.word === "string" &&
        typeof wordEntry.start === "number" &&
        typeof wordEntry.end === "number" &&
        typeof wordEntry.confidence === "number"
      );
    })
    .map((entry) => entry as TranscriptWord);
};

/**
 * Get user's speech analysis history with server-side processing
 */
export async function getSpeechHistory(
  userId: string,
  organizationId: string,
  options: {
    limit?: number;
    offset?: number;
    sortBy?: "date" | "score" | "duration";
    search?: string;
  } = {}
): Promise<{
  entries: HistoryEntry[];
  total: number;
  hasMore: boolean;
}> {
  const { limit = 20, offset = 0, sortBy = "date", search } = options;

  // Build where clause
  const where: Prisma.SpeechCoachSessionWhereInput = {
    userId,
    organizationId,
  };

  if (search) {
    where.OR = [
      { audioFileUrl: { contains: search, mode: "insensitive" } },
      { title: { contains: search, mode: "insensitive" } },
    ];
  }

  // Build orderBy clause - for score sorting we'll need to sort after fetching
  let orderBy: Prisma.SpeechCoachSessionOrderByWithRelationInput;
  switch (sortBy) {
    case "duration":
      orderBy = { duration: "desc" };
      break;
    case "score":
    case "date":
    default:
      orderBy = { createdAt: "desc" };
  }

  // Fetch sessions with analysis results
  const [sessions, totalCount] = await prisma.$transaction([
    prisma.speechCoachSession.findMany({
      where,
      orderBy,
      take: sortBy === "score" ? undefined : limit, // Fetch all for score sorting
      skip: sortBy === "score" ? undefined : offset,
      include: {
        speechCoachAnalysis: true,
        speechCoachTranscripts: {
          orderBy: { version: "asc" },
          select: {
            version: true,
            isFinal: true,
            createdAt: true,
          },
        },
      },
    }),
    prisma.speechCoachSession.count({ where }),
  ]);

  // Helper function to calculate overall score from scorecard
  const calculateOverallScore = (
    result: Partial<FinalResult> | null | undefined
  ): number => {
    const scorecard = Array.isArray(result?.scorecard)
      ? (result.scorecard as ScorecardItem[])
      : [];

    if (scorecard.length === 0) {
      return 0;
    }

    const total = scorecard.reduce((sum, item) => sum + (item.score ?? 0), 0);
    return Math.round(total / scorecard.length);
  };

  // Transform to HistoryEntry format and calculate overall scores
  const entriesWithScores: HistoryEntry[] = sessions.map((session) => {
    const analysis = session.speechCoachAnalysis;
    const hasAnalysisData = Boolean(analysis?.analysisData);
    const analysisData = hasAnalysisData ? analysis?.analysisData : undefined;
    const finalResult = hasAnalysisData
      ? mergeFinalResult(analysisData)
      : undefined;
    const analysisResult = hasAnalysisData
      ? toAnalysisResult(analysisData)
      : undefined;
    const overallScore = finalResult
      ? calculateOverallScore(finalResult)
      : undefined;

    return {
      id: session.id,
      sessionId: session.id,
      timestamp: session.createdAt.toISOString(),
      filename: session.audioFileUrl || `session-${session.id}.wav`,
      started: Boolean(session.started),
      duration: session.duration || 0,
      analysisResult,
      overallScore,
      finalResult,
      audioFormat: session.audioFormat,
      audioSize: session.audioSize,
      sampleRate: session.sampleRate,
      jobRole: session.jobRole,
      cluster: session.cluster,
      transcriptVersions: session.speechCoachTranscripts.map((item) => ({
        version: item.version,
        isFinal: item.isFinal,
        createdAt: item.createdAt.toISOString(),
      })),
    };
  });

  // Sort by score if requested
  if (sortBy === "score") {
    entriesWithScores.sort((a, b) => {
      const scoreA = typeof a.overallScore === "number" ? a.overallScore : -1;
      const scoreB = typeof b.overallScore === "number" ? b.overallScore : -1;
      return scoreB - scoreA;
    });
  }

  // Apply pagination for score sorting
  const entries =
    sortBy === "score"
      ? entriesWithScores.slice(offset, offset + limit)
      : entriesWithScores;

  return {
    entries,
    total: totalCount,
    hasMore: totalCount > offset + limit,
  };
}

/**
 * Get aggregated statistics for user's speech sessions
 */
export async function getSpeechStats(
  userId: string,
  organizationId: string,
  timeframe?: "week" | "month" | "year"
): Promise<{
  totalSessions: number;
  averageScore: number;
  totalDuration: number;
  bestScore: number;
  improvement: number;
  chartData: Array<{ date: string; score: number; duration: number }>;
}> {
  // Calculate date range
  let dateFilter: Date | undefined;
  if (timeframe) {
    const now = new Date();
    switch (timeframe) {
      case "week":
        dateFilter = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case "month":
        dateFilter = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case "year":
        dateFilter = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        break;
    }
  }

  const where: Prisma.SpeechCoachSessionWhereInput = {
    userId,
    organizationId,
    speechCoachAnalysis: {
      isNot: null, // Only sessions with analysis data
    },
    ...(dateFilter && { createdAt: { gte: dateFilter } }),
  };

  // Fetch all sessions for stats
  const sessions = await prisma.speechCoachSession.findMany({
    where,
    orderBy: { createdAt: "asc" },
    include: {
      speechCoachAnalysis: true,
    },
  });

  if (sessions.length === 0) {
    return {
      totalSessions: 0,
      averageScore: 0,
      totalDuration: 0,
      bestScore: 0,
      improvement: 0,
      chartData: [],
    };
  }

  // Helper function to calculate overall score from analysis data
  const calculateOverallScore = (
    analysis: { analysisData?: unknown } | null | undefined
  ): number => {
    const result = mergeFinalResult(analysis?.analysisData);
    const scorecard = result.scorecard ?? [];

    if (scorecard.length === 0) {
      return 0;
    }

    const total = scorecard.reduce((sum, item) => sum + (item.score ?? 0), 0);
    return Math.round(total / scorecard.length);
  };

  // Calculate statistics
  const totalSessions = sessions.length;
  const totalDuration = sessions.reduce((sum, s) => sum + (s.duration || 0), 0);

  // Calculate scores from analysis data
  const overallScores = sessions.map((s) => calculateOverallScore(s.speechCoachAnalysis));
  const averageScore =
    overallScores.length > 0
      ? Math.round(
          overallScores.reduce((a, b) => a + b, 0) / overallScores.length
        )
      : 0;
  const bestScore = Math.max(...overallScores, 0);

  // Calculate improvement (compare first vs last 5 sessions)
  const firstFive = overallScores.slice(0, 5);
  const lastFive = overallScores.slice(-5);
  const firstAvg =
    firstFive.length > 0
      ? firstFive.reduce((a, b) => a + b, 0) / firstFive.length
      : 0;
  const lastAvg =
    lastFive.length > 0
      ? lastFive.reduce((a, b) => a + b, 0) / lastFive.length
      : 0;
  const improvement = lastAvg - firstAvg;

  // Create chart data (group by day)
  const chartDataMap = new Map<
    string,
    { score: number; duration: number; count: number }
  >();

  sessions.forEach((session, index) => {
    const dateKey = session.createdAt.toISOString().split("T")[0];
    const existing = chartDataMap.get(dateKey);
    const sessionScore = overallScores[index];

    if (existing) {
      existing.score += sessionScore;
      existing.duration += session.duration || 0;
      existing.count += 1;
    } else {
      chartDataMap.set(dateKey, {
        score: sessionScore,
        duration: session.duration || 0,
        count: 1,
      });
    }
  });

  const chartData = Array.from(chartDataMap.entries()).map(([date, data]) => ({
    date,
    score: Math.round(data.score / data.count),
    duration: data.duration,
  }));

  return {
    totalSessions,
    averageScore,
    totalDuration,
    bestScore,
    improvement: Math.round(improvement),
    chartData,
  };
}

/**
 * Get speech practice cadence for recent timeline views
 */
export async function getSpeechCadence(
  userId: string,
  organizationId: string,
  options: {
    days?: number;
    includeUnscored?: boolean;
  } = {}
): Promise<Array<{ date: string; sessions: number; minutes: number }>> {
  const days = Math.max(7, options.days ?? 84);
  const includeUnscored = options.includeUnscored ?? true;

  const now = new Date();
  const since = new Date(now);
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (days - 1));

  const where: Prisma.SpeechCoachSessionWhereInput = {
    userId,
    organizationId,
    createdAt: { gte: since },
    ...(includeUnscored
      ? {}
      : {
          speechCoachAnalysis: {
            isNot: null,
          },
        }),
  };

  const sessions = await prisma.speechCoachSession.findMany({
    where,
    select: {
      createdAt: true,
      duration: true,
    },
  });

  const buckets = new Map<string, { sessions: number; minutes: number }>();
  sessions.forEach((session) => {
    const dateKey = toDateKey(session.createdAt);
    const bucket = buckets.get(dateKey) ?? { sessions: 0, minutes: 0 };
    bucket.sessions += 1;
    bucket.minutes += Math.max(0, (session.duration ?? 0) / 60);
    buckets.set(dateKey, bucket);
  });

  const result: Array<{ date: string; sessions: number; minutes: number }> = [];
  for (let index = 0; index < days; index += 1) {
    const cursor = new Date(since);
    cursor.setDate(since.getDate() + index);
    const dateKey = toDateKey(cursor);
    const bucket = buckets.get(dateKey) ?? { sessions: 0, minutes: 0 };
    result.push({
      date: dateKey,
      sessions: bucket.sessions,
      minutes: Math.round(bucket.minutes * 10) / 10,
    });
  }

  return result;
}

/**
 * Get detailed analysis for a specific session
 */
export async function getSessionAnalysis(
  sessionId: string,
  userId: string,
  organizationId: string
): Promise<{
  analysisResult: AnalysisResult;
  finalResult: FinalResult;
  transcript?: TranscriptWord[];
} | null> {
  const session = await prisma.speechCoachSession.findFirst({
    where: {
      id: sessionId,
      userId,
      organizationId,
    },
    include: {
      speechCoachAnalysis: true,
    },
  });

  if (!session?.speechCoachAnalysis?.analysisData) {
    return null;
  }

  const analysisData = session.speechCoachAnalysis.analysisData as unknown;
  const finalResult = mergeFinalResult(analysisData);
  const analysisResult = toAnalysisResult(analysisData);
  const transcriptSource =
    analysisData && typeof analysisData === "object"
      ? (analysisData as Record<string, unknown>).transcript
      : undefined;
  const transcript = toTranscript(transcriptSource);

  return {
    analysisResult,
    finalResult,
    transcript,
 };
}

/**
 * Get recent performance areas for overview
 */
export async function getPerformanceAreas(
  userId: string,
  organizationId: string
): Promise<{
  pace: { status: "good" | "needs-work" | "poor"; average: number };
  clarity: { status: "good" | "needs-work" | "poor"; average: number };
  confidence: { status: "good" | "needs-work" | "poor"; average: number };
  consistency: { status: "good" | "needs-work" | "poor"; variance: number };
}> {
  // Get recent sessions with scorecards
  const recentSessions = await prisma.speechCoachSession.findMany({
    where: {
      userId,
      organizationId,
      speechCoachAnalysis: {
        isNot: null,
      },
      createdAt: {
        gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // Last 30 days
      },
    },
    include: {
      speechCoachAnalysis: true,
    },
    take: 10,
  });

  if (recentSessions.length === 0) {
    return {
      pace: { status: "good", average: 0 },
      clarity: { status: "good", average: 0 },
      confidence: { status: "good", average: 0 },
      consistency: { status: "good", variance: 0 },
    };
  }

  // Extract scorecard data
  const scorecards = recentSessions
    .map((session) => mergeFinalResult(session.speechCoachAnalysis?.analysisData).scorecard)
    .filter((scorecard) => scorecard.length > 0);

  // Calculate averages for different areas
  const calculateAreaAverage = (areaName: string) => {
    const scores = scorecards
      .map((scorecard) =>
        scorecard.find((item) =>
          (item.name ?? '').toLowerCase().includes(areaName.toLowerCase())
        )?.score ?? null
      )
      .filter((score): score is number => score !== null);

    return scores.length > 0
      ? scores.reduce((a, b) => a + b, 0) / scores.length
      : 0;
  };

  const paceAvg = calculateAreaAverage("pace");
  const clarityAvg = calculateAreaAverage("clarity");
  const confidenceAvg = calculateAreaAverage("confidence");

  // Calculate consistency (variance in overall scores)
  const calculateOverallScore = (analysisData: unknown): number => {
    const result = mergeFinalResult(analysisData);
    const { scorecard } = result;
    if (scorecard.length === 0) {
      return 0;
    }

    const total = scorecard.reduce((sum, item) => sum + (item.score ?? 0), 0);
    return Math.round(total / scorecard.length);
  };

  const overallScores = recentSessions.map((s) =>
    calculateOverallScore(s.speechCoachAnalysis?.analysisData)
  );
  const avgOverall =
    overallScores.length > 0
      ? overallScores.reduce((a, b) => a + b, 0) / overallScores.length
      : 0;
  const variance =
    overallScores.length > 0
      ? overallScores.reduce(
          (sum, score) => sum + Math.pow(score - avgOverall, 2),
          0
        ) / overallScores.length
      : 0;

  const getStatus = (score: number): "good" | "needs-work" | "poor" => {
    if (score >= 80) return "good";
    if (score >= 60) return "needs-work";
    return "poor";
  };

  const getConsistencyStatus = (
    variance: number
  ): "good" | "needs-work" | "poor" => {
    if (variance <= 100) return "good"; // Low variance = consistent
    if (variance <= 300) return "needs-work";
    return "poor";
  };

  return {
    pace: { status: getStatus(paceAvg), average: Math.round(paceAvg) },
    clarity: { status: getStatus(clarityAvg), average: Math.round(clarityAvg) },
    confidence: {
      status: getStatus(confidenceAvg),
      average: Math.round(confidenceAvg),
    },
    consistency: {
      status: getConsistencyStatus(variance),
      variance: Math.round(variance),
    },
  };
}

/**
 * Utility function to get authenticated user from server context
 */
export async function getAuthenticatedUser() {
  const session = await getServerSession();

  if (!session?.user?.id) {
    throw new Error("Not authenticated");
  }

  return session.user;
}

export { prisma };

function toDateKey(value: Date): string {
  const copy = new Date(value);
  copy.setHours(0, 0, 0, 0);
  const year = copy.getFullYear();
  const month = String(copy.getMonth() + 1).padStart(2, "0");
  const day = String(copy.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
