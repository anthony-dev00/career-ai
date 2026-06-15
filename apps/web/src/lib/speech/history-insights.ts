
import {
  HistoryEntry,
  FinalResult,
  ScorecardItem,
  Issue,
  AnalysisResult,
  SpeechAnalysisPayload,
} from "@/types/speech-analysis";
import {
  canonicalizeSpeechDimensionLabel,
  groupSpeechDimensionCounts,
  type SpeechDimensionCountGroup,
} from "@/lib/speech/dimension-taxonomy";

export type SeverityKey = "high" | "medium" | "low";

interface PhraseStats {
  count: number;
  lastSeen: number;
}

export interface SpeechDimensionTrendPoint {
  id: string;
  date: string;
  createdAt: string;
  [dimension: string]: string | number;
}

export interface SpeechMetricTrendPoint {
  id: string;
  date: string;
  createdAt: string;
  paceWpm: number | null;
  fillerRatePerMin: number | null;
  loudnessLufs: number | null;
  pauseCount: number | null;
  pauseSeconds: number | null;
  pitchVariation: number | null;
  voicedRatio: number | null;
  hnrDb: number | null;
  jitterLocal: number | null;
  shimmerLocal: number | null;
}

export interface SpeechModeItem {
  label: string;
  count: number;
}

export interface AggregatedInsights {
  dimensionScores: Array<{
    section: string;
    score: number;
    improvement: number;
    trend: "up" | "down" | "stable";
  }>;
  severityData: Array<{ priority: string; count: number; percentage: number }>;
  issueDistribution: Array<{
    type: string;
    count: number;
    percentage: number;
    color: string;
  }>;
  issueGroups: SpeechDimensionCountGroup[];
  topImproving: string[];
  focusSignals: string[];
  dimensionScoreTrend: SpeechDimensionTrendPoint[];
  dimensionIssueTrend: SpeechDimensionTrendPoint[];
  dimensionStrengthTrend: SpeechDimensionTrendPoint[];
  metricTrend: SpeechMetricTrendPoint[];
  topStrengthModes: SpeechModeItem[];
  topWeaknessModes: SpeechModeItem[];
  transcriptVersionUsage: Array<{
    version: string;
    count: number;
    finalized: number;
  }>;
  audioFormatDistribution: Array<{ label: string; count: number }>;
  sampleRateDistribution: Array<{ label: string; count: number }>;
  targetAdherence: Array<{
    metric: string;
    actual: number;
    target: number;
    delta: number;
  }>;
}

export interface SpeechOverviewInsights {
  headline: {
    totalRuns: number;
    latestScore: number;
    averageScore: number;
    bestScore: number;
    lowestScore: number;
    scoreDelta: number;
    streakDays: number;
    sessionsLast7Days: number;
    totalPracticeMinutes: number;
    averageDurationSeconds: number;
  };
  trend: {
    scoreSeries: Array<{ id: string; date: string; score: number; label: string }>;
    cadenceSeries: Array<{ date: string; sessions: number; minutes: number }>;
  };
  dimensions: {
    scores: Array<{
      section: string;
      score: number;
      improvement: number;
      trend: "up" | "down" | "stable";
    }>;
    scoreTrend: SpeechDimensionTrendPoint[];
    issueTrend: SpeechDimensionTrendPoint[];
    strengthTrend: SpeechDimensionTrendPoint[];
  };
  diagnostics: {
    metricTrend: SpeechMetricTrendPoint[];
    targetAdherence: AggregatedInsights["targetAdherence"];
    severityData: AggregatedInsights["severityData"];
    issueDistribution: AggregatedInsights["issueDistribution"];
    issueGroups: AggregatedInsights["issueGroups"];
    topStrengthModes: SpeechModeItem[];
    topWeaknessModes: SpeechModeItem[];
  };
  coaching: {
    queue: Array<{
      id: string;
      title: string;
      severity: "high" | "medium" | "low";
      fix: string;
      drill?: string;
      sessionId: string;
    }>;
    nextActions: string[];
    wins: string[];
    focus: string[];
  };
  recentSessions: Array<{
    sessionId: string;
    createdAt: string;
    status: "Completed" | "Processing" | "Not started";
    score: number | null;
    duration: number;
  }>;
}

export function prepareAnalysisPayload(
  entry: HistoryEntry
): SpeechAnalysisPayload | null {
  const finalResult = parseFinalResult(entry.finalResult);
  if (!finalResult) return null;

  let metrics: Partial<AnalysisResult> | undefined = entry.analysisResult;
  if (!metrics) {
    const raw = entry.finalResult as unknown;
    if (raw && typeof raw === "object") {
      const record = raw as Record<string, unknown>;
      if (record.analysisResult && typeof record.analysisResult === "object") {
        metrics = record.analysisResult as Partial<AnalysisResult>;
      } else if (record.analysis && typeof record.analysis === "object") {
        metrics = record.analysis as Partial<AnalysisResult>;
      }
    }
  }

  return {
    ...finalResult,
    analysisResult: metrics,
    result: finalResult,
  };
}

export function parseFinalResult(raw: unknown): FinalResult | null {
  if (!raw) return null;

  let data: unknown = raw;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }

  if (!data || typeof data !== "object") {
    return null;
  }

  const record = data as Record<string, unknown>;

  const scorecard = Array.isArray(record.scorecard)
    ? (record.scorecard as ScorecardItem[])
    : [];
  const issues = Array.isArray(record.issues)
    ? (record.issues as Issue[])
    : [];
  const top_moments = Array.isArray(record.top_moments)
    ? (record.top_moments as FinalResult["top_moments"])
    : [];
  const rewrites = Array.isArray(record.rewrites)
    ? (record.rewrites as FinalResult["rewrites"])
    : [];
  const drills = Array.isArray(record.drills)
    ? (record.drills as string[])
    : [];

  const targetsSource =
    record.targets && typeof record.targets === "object"
      ? (record.targets as Record<string, unknown>)
      : {};

  const targets = {
    pace_wpm: Number.isFinite(targetsSource.pace_wpm)
      ? Number(targetsSource.pace_wpm)
      : 150,
    filler_rate_per_min: Number.isFinite(targetsSource.filler_rate_per_min)
      ? Number(targetsSource.filler_rate_per_min)
      : 0,
    loudness_lufs: Number.isFinite(targetsSource.loudness_lufs)
      ? Number(targetsSource.loudness_lufs)
      : -18,
  };

  return {
    summary:
      typeof record.summary === "string"
        ? (record.summary as string)
        : "Analysis ready",
    scorecard,
    issues,
    top_moments,
    rewrites,
    drills,
    targets,
  };
}

export function resolveAverageScore(entry: HistoryEntry): number | null {
  if (typeof entry.overallScore === "number") {
    return Math.round(entry.overallScore);
  }

  const card = entry.finalResult?.scorecard;
  if (!card || card.length === 0) {
    return null;
  }

  const total = card.reduce((acc, item) => acc + (item.score || 0), 0);
  return Math.round(total / card.length);
}

export function buildSpeechPayloadMap(
  history: HistoryEntry[]
): Record<string, SpeechAnalysisPayload> {
  return history.reduce<Record<string, SpeechAnalysisPayload>>((map, entry) => {
    const payload = prepareAnalysisPayload(entry);
    if (payload) {
      map[entry.id] = payload;
    }
    return map;
  }, {});
}

export function buildSpeechScoreSeries(
  history: HistoryEntry[],
  payloadMap: Record<string, SpeechAnalysisPayload>
): Array<{ date: string; score: number; issues: number; recommendations: number }> {
  const chronological = [...history]
    .sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    )
    .filter((entry) => resolveAverageScore(entry) !== null)
    .slice(-30);

  const formatter = new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  });

  return chronological.map((entry) => ({
    date: formatter.format(new Date(entry.timestamp)),
    score: resolveAverageScore(entry) ?? 0,
    issues:
      payloadMap[entry.id]?.issues?.length ?? entry.finalResult?.issues?.length ?? 0,
    recommendations:
      payloadMap[entry.id]?.drills?.length ?? entry.finalResult?.drills?.length ?? 0,
  }));
}

export function computeAggregatedInsights(
  history: HistoryEntry[],
  payloadMap: Record<string, SpeechAnalysisPayload>
): AggregatedInsights {
  if (!history.length) {
    return {
      dimensionScores: [],
      severityData: [],
      issueDistribution: [],
      issueGroups: [],
      topImproving: [],
      focusSignals: [],
      dimensionScoreTrend: [],
      dimensionIssueTrend: [],
      dimensionStrengthTrend: [],
      metricTrend: [],
      topStrengthModes: [],
      topWeaknessModes: [],
      transcriptVersionUsage: [],
      audioFormatDistribution: [],
      sampleRateDistribution: [],
      targetAdherence: [],
    };
  }

  const ordered = [...history].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  const dimensionMap = new Map<
    string,
    { total: number; count: number; first?: number; last?: number }
  >();
  const severityBuckets: Record<SeverityKey, number> = {
    high: 0,
    medium: 0,
    low: 0,
  };
  const dimensionIssueMap = new Map<string, number>();
  const strengthModeMap = new Map<string, PhraseStats>();
  const weaknessModeMap = new Map<string, PhraseStats>();
  const transcriptVersionMap = new Map<number, { count: number; finalized: number }>();
  const audioFormatMap = new Map<string, number>();
  const sampleRateMap = new Map<string, number>();
  const targetAccumulator = {
    pace: { metric: "Pace (WPM)", target: 0, actual: 0, count: 0 },
    fillers: { metric: "Fillers (/min)", target: 0, actual: 0, count: 0 },
    loudness: { metric: "Loudness (LUFS)", target: 0, actual: 0, count: 0 },
  };

  const dimensionScoreTrend: SpeechDimensionTrendPoint[] = [];
  const dimensionIssueTrend: SpeechDimensionTrendPoint[] = [];
  const dimensionStrengthTrend: SpeechDimensionTrendPoint[] = [];
  const metricTrend: SpeechMetricTrendPoint[] = [];

  ordered.forEach((entry, index) => {
    const payload = payloadMap[entry.id];
    const result = payload?.result;
    const metrics = extractMetricSnapshot(payload, entry);
    const dateLabel = formatShortDate(entry.timestamp);

    const scorePoint: SpeechDimensionTrendPoint = {
      id: entry.id,
      date: dateLabel,
      createdAt: entry.timestamp,
    };
    const issuePoint: SpeechDimensionTrendPoint = {
      id: entry.id,
      date: dateLabel,
      createdAt: entry.timestamp,
    };
    const strengthPoint: SpeechDimensionTrendPoint = {
      id: entry.id,
      date: dateLabel,
      createdAt: entry.timestamp,
    };

    if (entry.audioFormat) {
      audioFormatMap.set(
        entry.audioFormat,
        (audioFormatMap.get(entry.audioFormat) ?? 0) + 1
      );
    }
    if (entry.sampleRate) {
      const key = `${entry.sampleRate} Hz`;
      sampleRateMap.set(key, (sampleRateMap.get(key) ?? 0) + 1);
    }
    entry.transcriptVersions?.forEach((version) => {
      const stats = transcriptVersionMap.get(version.version) ?? {
        count: 0,
        finalized: 0,
      };
      stats.count += 1;
      if (version.isFinal) stats.finalized += 1;
      transcriptVersionMap.set(version.version, stats);
    });

    if (result?.scorecard?.length) {
      result.scorecard.forEach((item) => {
        if (typeof item.score !== "number" || Number.isNaN(item.score)) return;
        const key = normalizeDimension(item.name || "Overall");
        const score = clampScore(item.score);
        scorePoint[key] = score;

        const stats = dimensionMap.get(key) ?? { total: 0, count: 0 };
        if (stats.count === 0) {
          stats.first = score;
        }
        stats.total += score;
        stats.count += 1;
        stats.last = score;
        dimensionMap.set(key, stats);

        if (score >= 85) {
          strengthPoint[key] = ((strengthPoint[key] as number | undefined) ?? 0) + 1;
          registerPhrase(strengthModeMap, key, index);
        }
        if (score <= 60) {
          registerPhrase(weaknessModeMap, key, index);
        }
      });
    }

    if (result?.issues?.length) {
      result.issues.forEach((issue) => {
        const severity = normalizeSeverity(issue.severity);
        severityBuckets[severity] += 1;
        const key = normalizeDimension(issue.dimension || "Overall");
        issuePoint[key] = ((issuePoint[key] as number | undefined) ?? 0) + 1;
        dimensionIssueMap.set(key, (dimensionIssueMap.get(key) ?? 0) + 1);
        if (severity === "high") {
          registerPhrase(weaknessModeMap, key, index);
        }
      });
    }

    if (result?.targets) {
      if (typeof metrics.paceWpm === "number") {
        targetAccumulator.pace.actual += metrics.paceWpm;
        targetAccumulator.pace.target += result.targets.pace_wpm;
        targetAccumulator.pace.count += 1;
      }
      if (typeof metrics.fillerRatePerMin === "number") {
        targetAccumulator.fillers.actual += metrics.fillerRatePerMin;
        targetAccumulator.fillers.target += result.targets.filler_rate_per_min;
        targetAccumulator.fillers.count += 1;
      }
      if (typeof metrics.loudnessLufs === "number") {
        targetAccumulator.loudness.actual += metrics.loudnessLufs;
        targetAccumulator.loudness.target += result.targets.loudness_lufs;
        targetAccumulator.loudness.count += 1;
      }
    }

    metricTrend.push({
      id: entry.id,
      date: dateLabel,
      createdAt: entry.timestamp,
      ...metrics,
    });
    dimensionScoreTrend.push(scorePoint);
    dimensionIssueTrend.push(issuePoint);
    dimensionStrengthTrend.push(strengthPoint);
  });

  const dimensionScores = Array.from(dimensionMap.entries())
    .map(([section, stats]) => {
      const average = stats.count ? stats.total / stats.count : 0;
      const improvementRaw =
        typeof stats.last === "number" && typeof stats.first === "number"
          ? stats.last - stats.first
          : 0;
      let trend: "up" | "down" | "stable" = "stable";
      if (improvementRaw >= 3) trend = "up";
      else if (improvementRaw <= -3) trend = "down";

      return {
        section,
        score: Math.max(0, Math.round(average)),
        improvement: Math.round(improvementRaw),
        trend,
      };
    })
    .sort((a, b) => b.score - a.score);

  const totalSeverity =
    severityBuckets.high + severityBuckets.medium + severityBuckets.low;
  const severityData = (Object.keys(severityBuckets) as SeverityKey[])
    .map((key) => ({
      priority: titleCase(key),
      count: severityBuckets[key],
      percentage: totalSeverity
        ? Math.round((severityBuckets[key] / totalSeverity) * 100)
        : 0,
    }))
    .filter((item) => item.count > 0);

  const colors = [
    "#6366f1",
    "#ec4899",
    "#22c55e",
    "#f97316",
    "#0ea5e9",
    "#a855f7",
  ];
  const totalIssues = Array.from(dimensionIssueMap.values()).reduce(
    (acc, count) => acc + count,
    0
  );
  const issueDistribution = Array.from(dimensionIssueMap.entries()).map(
    ([dimension, count], index) => ({
      type: dimension,
      count,
      percentage: totalIssues ? Math.round((count / totalIssues) * 100) : 0,
      color: colors[index % colors.length],
    })
  );
  const issueGroups = groupSpeechDimensionCounts(
    Array.from(dimensionIssueMap.entries()).map(([label, count]) => ({
      label,
      count,
    }))
  );

  const topImproving = dimensionScores
    .filter((item) => item.improvement > 0)
    .sort((a, b) => b.improvement - a.improvement)
    .slice(0, 3)
    .map((item) => `${item.section}: +${item.improvement}`);

  const focusSignals = dimensionScores
    .slice()
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map((item) => `${item.section}: ${item.score}/100`);

  const transcriptVersionUsage = Array.from(transcriptVersionMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([version, stats]) => ({
      version: `v${version}`,
      count: stats.count,
      finalized: stats.finalized,
    }));

  const targetAdherence = Object.values(targetAccumulator)
    .filter((entry) => entry.count > 0)
    .map((entry) => {
      const target = roundTo(entry.target / entry.count, 1);
      const actual = roundTo(entry.actual / entry.count, 1);
      return {
        metric: entry.metric,
        target,
        actual,
        delta: roundTo(actual - target, 1),
      };
    });

  return {
    dimensionScores,
    severityData,
    issueDistribution,
    issueGroups,
    topImproving,
    focusSignals,
    dimensionScoreTrend,
    dimensionIssueTrend,
    dimensionStrengthTrend,
    metricTrend,
    topStrengthModes: toModeItems(strengthModeMap),
    topWeaknessModes: toModeItems(weaknessModeMap),
    transcriptVersionUsage,
    audioFormatDistribution: toDistribution(audioFormatMap),
    sampleRateDistribution: toDistribution(sampleRateMap),
    targetAdherence,
  };
}

export function buildSpeechOverviewInsights(params: {
  history: HistoryEntry[];
  stats: {
    totalSessions: number;
    averageScore: number;
    totalDuration: number;
    bestScore: number;
    improvement: number;
    chartData: Array<{ date: string; score: number; duration: number }>;
  };
  performanceAreas: {
    pace: { status: "good" | "needs-work" | "poor"; average: number };
    clarity: { status: "good" | "needs-work" | "poor"; average: number };
    confidence: { status: "good" | "needs-work" | "poor"; average: number };
    consistency: { status: "good" | "needs-work" | "poor"; variance: number };
  };
  cadenceSeries?: Array<{ date: string; sessions: number; minutes: number }>;
  now?: Date;
}): SpeechOverviewInsights {
  const {
    history,
    stats,
    performanceAreas,
    cadenceSeries,
    now = new Date(),
  } = params;

  if (history.length === 0) {
    return {
      headline: {
        totalRuns: 0,
        latestScore: 0,
        averageScore: 0,
        bestScore: 0,
        lowestScore: 0,
        scoreDelta: 0,
        streakDays: 0,
        sessionsLast7Days: 0,
        totalPracticeMinutes: 0,
        averageDurationSeconds: 0,
      },
      trend: {
        scoreSeries: [],
        cadenceSeries: cadenceSeries ?? [],
      },
      dimensions: {
        scores: [],
        scoreTrend: [],
        issueTrend: [],
        strengthTrend: [],
      },
      diagnostics: {
        metricTrend: [],
        targetAdherence: [],
        severityData: [],
        issueDistribution: [],
        issueGroups: [],
        topStrengthModes: [],
        topWeaknessModes: [],
      },
      coaching: {
        queue: [],
        nextActions: [],
        wins: [],
        focus: [],
      },
      recentSessions: [],
    };
  }

  const payloadMap = buildSpeechPayloadMap(history);
  const aggregated = computeAggregatedInsights(history, payloadMap);

  const ordered = [...history].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
  const scored = ordered.filter(
    (entry): entry is HistoryEntry => typeof resolveAverageScore(entry) === "number"
  );
  const latestScored = scored.at(-1);
  const firstScored = scored[0];
  const latestScore = latestScored ? resolveAverageScore(latestScored) ?? 0 : 0;
  const firstScore = firstScored ? resolveAverageScore(firstScored) ?? 0 : 0;
  const lowestScore = scored.length
    ? Math.min(...scored.map((entry) => resolveAverageScore(entry) ?? 0))
    : 0;

  const scoreSeriesSource = scored.slice(-30);
  const scoreSeriesBase = Math.max(0, scored.length - scoreSeriesSource.length);
  const scoreSeries = scoreSeriesSource.map((entry, index) => ({
    id: entry.id,
    date: formatShortDate(entry.timestamp),
    score: resolveAverageScore(entry) ?? 0,
    label: `Speech run ${scoreSeriesBase + index + 1}`,
  }));

  const sessionsLast7Days = history.filter((entry) => {
    const ts = new Date(entry.timestamp).getTime();
    return ts >= now.getTime() - 7 * 24 * 60 * 60 * 1000;
  }).length;

  const durationValues = history
    .map((entry) => entry.duration ?? 0)
    .filter((value) => value > 0);
  const totalDurationSeconds = durationValues.reduce((sum, value) => sum + value, 0);
  const totalPracticeMinutes = Math.round(totalDurationSeconds / 60);
  const averageDurationSeconds = durationValues.length
    ? Math.round(totalDurationSeconds / durationValues.length)
    : 0;

  const cadence = cadenceSeries ?? buildFallbackCadenceSeries(history, 84, now);

  const consistencyScore = Math.round(
    Math.max(0, 100 - Math.min(70, performanceAreas.consistency.variance * 12))
  );

  const dimensions = [
    {
      section: "Pace",
      score: clampScore(performanceAreas.pace.average || 0),
      ...resolveDimensionChange(aggregated.dimensionScores, ["pace"]),
    },
    {
      section: "Clarity",
      score: clampScore(performanceAreas.clarity.average || 0),
      ...resolveDimensionChange(aggregated.dimensionScores, ["clarity", "articulation"]),
    },
    {
      section: "Confidence",
      score: clampScore(performanceAreas.confidence.average || 0),
      ...resolveDimensionChange(aggregated.dimensionScores, ["confidence"]),
    },
    {
      section: "Consistency",
      score: clampScore(consistencyScore),
      ...resolveDimensionChange(aggregated.dimensionScores, ["consistency", "steady"]),
    },
    {
      section: "Professionalism",
      score: clampScore(latestScore || stats.averageScore || 0),
      ...resolveDimensionChange(aggregated.dimensionScores, [
        "professional",
        "overall",
      ]),
    },
  ];

  const queue = buildCoachingQueue(history, payloadMap);

  const nextActions =
    uniqueText([
      ...queue.map((item) => item.drill ?? item.fix),
      ...(latestScored
        ? (payloadMap[latestScored.id]?.drills ?? latestScored.finalResult?.drills ?? [])
        : []),
    ]).slice(0, 3);

  const wins =
    aggregated.topImproving.length > 0
      ? aggregated.topImproving.slice(0, 3)
      : aggregated.topStrengthModes.slice(0, 3).map((item) => `${item.label} (${item.count})`);

  const focus =
    aggregated.focusSignals.length > 0
      ? aggregated.focusSignals.slice(0, 3)
      : dimensions
          .slice()
          .sort((a, b) => a.score - b.score)
          .slice(0, 3)
          .map((item) => `${item.section}: ${item.score}/100`);

  const recentSessions = [...history]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 5)
    .map((entry) => {
      const score = resolveAverageScore(entry);
      const status: "Completed" | "Processing" | "Not started" =
        typeof score === "number"
          ? "Completed"
          : entry.started === false
            ? "Not started"
            : "Processing";

      return {
        sessionId: entry.sessionId,
        createdAt: entry.timestamp,
        status,
        score,
        duration: entry.duration ?? 0,
      };
    });

  return {
    headline: {
      totalRuns: history.length,
      latestScore: clampScore(latestScore),
      averageScore: clampScore(stats.averageScore || latestScore),
      bestScore: clampScore(stats.bestScore || latestScore),
      lowestScore: clampScore(lowestScore),
      scoreDelta: Math.round(latestScore - firstScore),
      streakDays: computeStreakDays(history),
      sessionsLast7Days,
      totalPracticeMinutes,
      averageDurationSeconds,
    },
    trend: {
      scoreSeries,
      cadenceSeries: cadence,
    },
    dimensions: {
      scores: dimensions,
      scoreTrend: aggregated.dimensionScoreTrend,
      issueTrend: aggregated.dimensionIssueTrend,
      strengthTrend: aggregated.dimensionStrengthTrend,
    },
    diagnostics: {
      metricTrend: aggregated.metricTrend,
      targetAdherence: aggregated.targetAdherence,
      severityData: aggregated.severityData,
      issueDistribution: aggregated.issueDistribution,
      issueGroups: aggregated.issueGroups,
      topStrengthModes: aggregated.topStrengthModes,
      topWeaknessModes: aggregated.topWeaknessModes,
    },
    coaching: {
      queue,
      nextActions,
      wins,
      focus,
    },
    recentSessions,
  };
}

function extractMetricSnapshot(
  payload: SpeechAnalysisPayload | undefined,
  entry: HistoryEntry
) {
  const analysis = payload?.analysisResult ?? entry.analysisResult;
  const longPauses = Array.isArray(analysis?.long_pauses)
    ? analysis.long_pauses
    : [];
  const pauseSeconds = longPauses.reduce((sum, segment) => {
    return sum + (typeof segment.duration === "number" ? segment.duration : 0);
  }, 0);

  const paceWpm = asNumber(analysis?.wpm);
  const fillerRatePerMin = asNumber(analysis?.fillers_llm?.rate_per_min);
  const loudnessLufs = asNumber(analysis?.loudness?.lufs_integrated);
  const pitchVariation =
    asNumber(analysis?.opensmile_summary?.pitch_semitone_range) ??
    asNumber(analysis?.librosa_summary?.pitch_semitone_range);
  const voicedRatio =
    asNumber(analysis?.opensmile_summary?.voiced_ratio) ??
    asNumber(analysis?.librosa_summary?.voiced_ratio);
  const hnrDb =
    asNumber(analysis?.parselmouth?.hnr_db) ??
    asNumber(analysis?.opensmile_summary?.hnr) ??
    asNumber(analysis?.librosa_summary?.hnr);
  const jitterLocal =
    asNumber(analysis?.parselmouth?.jitter_local) ??
    asNumber(analysis?.opensmile_summary?.jitter_local) ??
    asNumber(analysis?.librosa_summary?.jitter_local);
  const shimmerLocal =
    asNumber(analysis?.parselmouth?.shimmer_local) ??
    asNumber(analysis?.opensmile_summary?.shimmer_local) ??
    asNumber(analysis?.librosa_summary?.shimmer_local);

  return {
    paceWpm,
    fillerRatePerMin,
    loudnessLufs,
    pauseCount: longPauses.length ? longPauses.length : null,
    pauseSeconds: longPauses.length ? roundTo(pauseSeconds, 1) : null,
    pitchVariation,
    voicedRatio: voicedRatio != null ? roundTo(voicedRatio * 100, 1) : null,
    hnrDb,
    jitterLocal,
    shimmerLocal,
  };
}

function registerPhrase(map: Map<string, PhraseStats>, value: string, index: number) {
  const normalized = normalizeDimension(value);
  if (!normalized) return;
  const stats = map.get(normalized);
  if (stats) {
    stats.count += 1;
    stats.lastSeen = index;
  } else {
    map.set(normalized, { count: 1, lastSeen: index });
  }
}

function toModeItems(map: Map<string, PhraseStats>): SpeechModeItem[] {
  return Array.from(map.entries())
    .sort((a, b) => {
      if (b[1].count !== a[1].count) return b[1].count - a[1].count;
      if (b[1].lastSeen !== a[1].lastSeen) return b[1].lastSeen - a[1].lastSeen;
      return a[0].localeCompare(b[0]);
    })
    .slice(0, 10)
    .map(([label, stats]) => ({
      label,
      count: stats.count,
    }));
}

function normalizeDimension(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "Overall";
  return canonicalizeSpeechDimensionLabel(trimmed);
}

function buildFallbackCadenceSeries(
  history: HistoryEntry[],
  days: number,
  now: Date
): Array<{ date: string; sessions: number; minutes: number }> {
  const map = new Map<string, { sessions: number; minutes: number }>();

  history.forEach((entry) => {
    const key = toDateKey(new Date(entry.timestamp));
    const existing = map.get(key) ?? { sessions: 0, minutes: 0 };
    existing.sessions += 1;
    existing.minutes += Math.max(0, (entry.duration ?? 0) / 60);
    map.set(key, existing);
  });

  const points: Array<{ date: string; sessions: number; minutes: number }> = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const cursor = new Date(now);
    cursor.setHours(0, 0, 0, 0);
    cursor.setDate(cursor.getDate() - i);
    const key = toDateKey(cursor);
    const value = map.get(key) ?? { sessions: 0, minutes: 0 };
    points.push({
      date: key,
      sessions: value.sessions,
      minutes: roundTo(value.minutes, 1),
    });
  }

  return points;
}

function computeStreakDays(history: HistoryEntry[]): number {
  const dateKeys = new Set(
    history.map((entry) => toDateKey(new Date(entry.timestamp)))
  );
  const latest = [...dateKeys].sort((a, b) => b.localeCompare(a)).at(0);

  if (!latest) return 0;

  let streak = 0;
  const cursor = fromDateKey(latest);
  cursor.setHours(0, 0, 0, 0);

  while (dateKeys.has(toDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

function toDateKey(value: Date): string {
  const copy = new Date(value);
  copy.setHours(0, 0, 0, 0);
  const year = copy.getFullYear();
  const month = String(copy.getMonth() + 1).padStart(2, "0");
  const day = String(copy.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function fromDateKey(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

function resolveDimensionChange(
  dimensions: AggregatedInsights["dimensionScores"],
  candidates: string[]
): {
  improvement: number;
  trend: "up" | "down" | "stable";
} {
  const dimension = dimensions.find((item) => {
    const normalized = item.section.toLowerCase();
    return candidates.some((candidate) => normalized.includes(candidate));
  });

  return {
    improvement: dimension?.improvement ?? 0,
    trend: dimension?.trend ?? "stable",
  };
}

function buildCoachingQueue(
  history: HistoryEntry[],
  payloadMap: Record<string, SpeechAnalysisPayload>
): SpeechOverviewInsights["coaching"]["queue"] {
  const severityOrder = { high: 0, medium: 1, low: 2 } as const;
  const dedupe = new Set<string>();
  const queue: SpeechOverviewInsights["coaching"]["queue"] = [];

  const recent = [...history]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 10);

  recent.forEach((entry) => {
    const issues = payloadMap[entry.id]?.issues ?? entry.finalResult?.issues ?? [];
    issues.forEach((issue, index) => {
      const severity = normalizeSeverity(issue.severity);
      if (severity === "low") return;

      const fix =
        issue.how_to_fix?.trim() ||
        issue.why_it_matters?.trim() ||
        issue.what_happened?.trim() ||
        "Practice this dimension in your next run.";
      const title = titleCase(issue.dimension || `Coaching item ${index + 1}`);
      const dedupeKey = `${title.toLowerCase()}|${fix.toLowerCase()}`;

      if (dedupe.has(dedupeKey)) return;
      dedupe.add(dedupeKey);

      queue.push({
        id: `${entry.sessionId}-${index}`,
        title,
        severity,
        fix,
        drill: issue.drill?.trim() || undefined,
        sessionId: entry.sessionId,
      });
    });
  });

  return queue
    .sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity])
    .slice(0, 8);
}

function uniqueText(values: string[]): string[] {
  const seen = new Set<string>();
  return values
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
    .filter((value) => {
      const normalized = value.toLowerCase();
      if (seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    });
}

function normalizeSeverity(value: string | undefined): SeverityKey {
  const normalized = value?.toLowerCase();
  if (normalized === "high" || normalized === "critical") return "high";
  if (normalized === "low") return "low";
  return "medium";
}

function toDistribution(map: Map<string, number>) {
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

function roundTo(value: number, digits: number) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clampScore(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function formatShortDate(timestamp: string): string {
  const formatter = new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  });
  return formatter.format(new Date(timestamp));
}

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split(/[_\s]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
