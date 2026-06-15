import assert from "node:assert/strict";

import {
  buildSpeechOverviewInsights,
  computeAggregatedInsights,
  buildSpeechPayloadMap,
} from "@/lib/speech/history-insights";
import type { HistoryEntry } from "@/types/speech-analysis";

const baseStats = {
  totalSessions: 0,
  averageScore: 0,
  totalDuration: 0,
  bestScore: 0,
  improvement: 0,
  chartData: [],
};

const basePerformanceAreas = {
  pace: { status: "good" as const, average: 0 },
  clarity: { status: "good" as const, average: 0 },
  confidence: { status: "good" as const, average: 0 },
  consistency: { status: "good" as const, variance: 0 },
};

test("buildSpeechOverviewInsights returns safe defaults for empty history", () => {
  const insights = buildSpeechOverviewInsights({
    history: [],
    stats: baseStats,
    performanceAreas: basePerformanceAreas,
  });

  assert.equal(insights.headline.totalRuns, 0);
  assert.equal(insights.headline.streakDays, 0);
  assert.deepEqual(insights.trend.scoreSeries, []);
  assert.deepEqual(insights.coaching.queue, []);
  assert.deepEqual(insights.recentSessions, []);
});

test("streak and cadence are computed correctly with date gaps", () => {
  const history = [
    makeEntry({
      id: "s1",
      sessionId: "session-1",
      timestamp: "2026-03-01T10:00:00.000Z",
      duration: 300,
      score: 62,
    }),
    makeEntry({
      id: "s2",
      sessionId: "session-2",
      timestamp: "2026-03-02T10:00:00.000Z",
      duration: 320,
      score: 68,
    }),
    makeEntry({
      id: "s3",
      sessionId: "session-3",
      timestamp: "2026-03-03T10:00:00.000Z",
      duration: 340,
      score: 72,
    }),
    makeEntry({
      id: "s4",
      sessionId: "session-4",
      timestamp: "2026-03-04T10:00:00.000Z",
      duration: 360,
      score: 77,
    }),
  ];

  const insights = buildSpeechOverviewInsights({
    history,
    stats: {
      ...baseStats,
      totalSessions: 4,
      averageScore: 70,
      totalDuration: 1320,
      bestScore: 77,
    },
    performanceAreas: {
      pace: { status: "good", average: 75 },
      clarity: { status: "good", average: 73 },
      confidence: { status: "needs-work", average: 70 },
      consistency: { status: "good", variance: 2 },
    },
    now: new Date("2026-03-04T12:00:00.000Z"),
  });

  assert.equal(insights.headline.streakDays, 4);
  assert.equal(insights.headline.sessionsLast7Days, 4);
  assert.equal(insights.trend.cadenceSeries.length, 84);
  assert.equal(insights.trend.scoreSeries.length, 4);
  assert.equal(insights.headline.scoreDelta, 15);
});

test("coaching queue prioritizes high/medium issues and dedupes repeated guidance", () => {
  const history = [
    makeEntry({
      id: "priority",
      sessionId: "session-priority",
      timestamp: "2026-03-04T10:00:00.000Z",
      score: 70,
      issues: [
        {
          dimension: "pace",
          what_happened: "You rushed key points.",
          when: "middle",
          why_it_matters: "Clarity dropped.",
          how_to_fix: "Slow down by 10-15 WPM.",
          drill: "Read one paragraph slowly.",
          severity: "high",
        },
        {
          dimension: "pace",
          what_happened: "You rushed key points.",
          when: "middle",
          why_it_matters: "Clarity dropped.",
          how_to_fix: "Slow down by 10-15 WPM.",
          drill: "Read one paragraph slowly.",
          severity: "high",
        },
        {
          dimension: "clarity",
          what_happened: "Consonants blurred in long sentences.",
          when: "end",
          why_it_matters: "Message got harder to follow.",
          how_to_fix: "Pause before final clause.",
          drill: "Record two 30-second precision reps.",
          severity: "medium",
        },
        {
          dimension: "confidence",
          what_happened: "Slight hesitation.",
          when: "start",
          why_it_matters: "Minor impact.",
          how_to_fix: "Breathe before response.",
          drill: "Two short warmups.",
          severity: "low",
        },
      ],
    }),
  ];

  const insights = buildSpeechOverviewInsights({
    history,
    stats: {
      ...baseStats,
      totalSessions: 1,
      averageScore: 70,
      bestScore: 70,
    },
    performanceAreas: basePerformanceAreas,
    now: new Date("2026-03-04T12:00:00.000Z"),
  });

  assert.equal(insights.coaching.queue.length, 2);
  assert.equal(insights.coaching.queue[0]?.severity, "high");
  assert.equal(insights.coaching.queue[1]?.severity, "medium");
  assert.ok(
    insights.coaching.queue.every((item) => item.severity !== "low"),
    "low severity items should be excluded from queue"
  );
});

test("trend derivation handles partial metric payloads without throwing", () => {
  const history = [
    makeEntry({
      id: "m1",
      sessionId: "session-m1",
      timestamp: "2026-03-01T10:00:00.000Z",
      score: 65,
      analysisResult: {
        wpm: 142,
      },
    }),
    makeEntry({
      id: "m2",
      sessionId: "session-m2",
      timestamp: "2026-03-02T10:00:00.000Z",
      score: 69,
    }),
    makeEntry({
      id: "m3",
      sessionId: "session-m3",
      timestamp: "2026-03-03T10:00:00.000Z",
      score: 73,
      analysisResult: {
        fillers_llm: {
          total_count: 3,
          rate_per_min: 1.4,
          occurrences: [],
          bursts: [],
        },
      },
    }),
  ];

  const insights = buildSpeechOverviewInsights({
    history,
    stats: {
      ...baseStats,
      totalSessions: 3,
      averageScore: 69,
      bestScore: 73,
    },
    performanceAreas: basePerformanceAreas,
    now: new Date("2026-03-03T12:00:00.000Z"),
  });

  assert.equal(insights.diagnostics.metricTrend.length, 3);
  assert.ok(
    insights.diagnostics.metricTrend.some(
      (point) => point.paceWpm === null || typeof point.paceWpm === "number"
    )
  );
  assert.equal(insights.trend.scoreSeries.length, 3);
});

test("computeAggregatedInsights regression: still returns dimension and issue trends", () => {
  const history = [
    makeEntry({
      id: "r1",
      sessionId: "session-r1",
      timestamp: "2026-03-01T10:00:00.000Z",
      score: 60,
      issues: [
        {
          dimension: "pace",
          what_happened: "Too fast",
          when: "start",
          why_it_matters: "Hard to follow",
          how_to_fix: "Slow down",
          drill: "Metronome rep",
          severity: "high",
        },
      ],
    }),
    makeEntry({
      id: "r2",
      sessionId: "session-r2",
      timestamp: "2026-03-02T10:00:00.000Z",
      score: 75,
    }),
  ];

  const payloadMap = buildSpeechPayloadMap(history);
  const aggregated = computeAggregatedInsights(history, payloadMap);

  assert.equal(aggregated.dimensionScoreTrend.length, 2);
  assert.equal(aggregated.dimensionIssueTrend.length, 2);
  assert.ok(aggregated.severityData.length >= 1);
});

function makeEntry(input: {
  id: string;
  sessionId: string;
  timestamp: string;
  duration?: number;
  score: number;
  issues?: Array<{
    dimension: string;
    what_happened: string;
    when: string;
    why_it_matters: string;
    how_to_fix: string;
    drill: string;
    severity: "high" | "medium" | "low";
  }>;
  analysisResult?: HistoryEntry["analysisResult"];
}): HistoryEntry {
  return {
    id: input.id,
    sessionId: input.sessionId,
    timestamp: input.timestamp,
    filename: `${input.id}.wav`,
    started: true,
    duration: input.duration ?? 300,
    overallScore: input.score,
    analysisResult: input.analysisResult,
    finalResult: {
      summary: "ok",
      scorecard: [
        {
          name: "Pace",
          score: input.score,
          rationale: "Generated for test",
        },
      ],
      issues: input.issues ?? [],
      top_moments: [],
      rewrites: [],
      drills: [],
      targets: {
        pace_wpm: 150,
        filler_rate_per_min: 0,
        loudness_lufs: -18,
      },
    },
  };
}
