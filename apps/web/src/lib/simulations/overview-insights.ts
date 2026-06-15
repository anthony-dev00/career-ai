import { SimulationSceneType } from "@thorneai/db";

import type { SceneTypeTrendPoint, SceneTypeSeriesKey } from "@/components/simulation/analytics/SceneTypeScoreTrends";
import type { SimulationScoreTrendPoint } from "@/components/simulation/analytics/SimulationScoreTrend";
import type { SessionTypePerformancePoint } from "@/components/simulation/analytics/SessionTypePerformanceChart";
import type { InteractionMetricPoint } from "@/components/simulation/analytics/InteractionMetricRadar";
import type { InteractionScoreBreakdown } from "@/types/simulations/scoring";

export type SimulationOverviewSession = {
  id: string;
  cluster: string | null;
  role: string | null;
  overallScore: number | null;
  createdAt: Date;
  generationJob: { status: string } | null;
  tasks: Array<{
    _count: { scenes: number };
    scenes: Array<{
      id: string;
      type: SimulationSceneType;
      createdAt: Date;
      scores: Array<{
        status?: string;
        score: number;
        maxScore: number;
        createdAt: Date;
        breakdown: Record<string, unknown> | null;
      }>;
    }>;
  }>;
};

type SceneScoreEvent = {
  key: SceneTypeSeriesKey;
  value: number;
  createdAt: Date;
};

export type InteractionInsightPoint = {
  id: string;
  label: string;
  createdAt: Date;
  normalizedScore: number;
};

export interface InteractionInsightsSummary {
  average: number | null;
  best: InteractionInsightPoint | null;
  recent: InteractionInsightPoint[];
  totalScored: number;
}

export function calculateStats(simulations: SimulationOverviewSession[]) {
  const totalRuns = simulations.length;
  const readyRuns = simulations.filter((sim) =>
    sim.tasks.some((task) => task._count.scenes > 0)
  ).length;
  const runningRuns = simulations.filter(
    (sim) => sim.generationJob?.status === "running"
  ).length;
  const scored = simulations
    .map((sim) => sim.overallScore)
    .filter((score): score is number => typeof score === "number");
  const averageScore =
    scored.length > 0
      ? Math.round(
          scored.reduce((sum, score) => sum + score, 0) / scored.length
        )
      : NaN;

  return {
    totalRuns,
    readyRuns,
    runningRuns,
    averageScore,
  };
}

export function buildScoreHistory(
  simulations: SimulationOverviewSession[]
): SimulationScoreTrendPoint[] {
  const formatter = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  });

  return simulations
    .filter((sim) => typeof sim.overallScore === "number")
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((sim) => ({
      id: sim.id,
      score: Math.round(sim.overallScore ?? 0),
      date: formatter.format(sim.createdAt),
      label: sim.role ?? "Untitled run",
    }));
}

export function buildSceneTypeTrend(
  simulations: SimulationOverviewSession[]
): SceneTypeTrendPoint[] {
  const formatter = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  });

  return collectSceneScoreEvents(simulations).map((event) => ({
    date: formatter.format(event.createdAt),
    [event.key]: event.value,
  }));
}

export function summarizeSceneTypeScores(
  simulations: SimulationOverviewSession[]
) {
  const events = collectSceneScoreEvents(simulations);

  const aggregates: Record<SceneTypeSeriesKey, number[]> = {
    mcq: [],
    classify: [],
    call: [],
  };

  for (const event of events) {
    aggregates[event.key].push(event.value);
  }

  return (Object.keys(SCENE_SERIES_META) as SceneTypeSeriesKey[]).map((key) => {
    const values = aggregates[key];
    const average = values.length
      ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
      : null;
    const meta = SCENE_SERIES_META[key];
    return {
      key,
      label: meta.label,
      helper: meta.helper,
      average,
    };
  });
}

export function summarizeInteractionInsights(
  simulations: SimulationOverviewSession[],
): InteractionInsightsSummary {
  const scenes: InteractionInsightPoint[] = [];

  for (const simulation of simulations) {
    for (const task of simulation.tasks) {
      for (const scene of task.scenes ?? []) {
        if (scene.type !== SimulationSceneType.INTERACTION) {
          continue;
        }
        const latestScore = scene.scores[0];
        if (!latestScore) {
          continue;
        }
        scenes.push({
          id: scene.id,
          label: simulation.role ?? "Interaction scene",
          createdAt: scene.createdAt,
          normalizedScore: normalizeScore(latestScore.score, latestScore.maxScore),
        });
      }
    }
  }

  const recent = scenes.slice(0, 6);
  const totalScored = scenes.length;
  const average = totalScored
    ? Math.round(
        scenes.reduce((sum, entry) => sum + entry.normalizedScore, 0) /
          totalScored,
      )
    : null;
  const best =
    scenes
      .slice()
      .sort((a, b) => b.normalizedScore - a.normalizedScore)
      .at(0) ?? null;

  return {
    recent,
    totalScored,
    average,
    best,
  };
}

export function buildSessionTypePerformance(
  simulations: SimulationOverviewSession[],
): SessionTypePerformancePoint[] {
  const formatter = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  });

  const entries = simulations.map((simulation) => {
    const aggregates = {
      [SimulationSceneType.CHOICE]: { sum: 0, count: 0 },
      [SimulationSceneType.CLASSIFY]: { sum: 0, count: 0 },
      [SimulationSceneType.INTERACTION]: { sum: 0, count: 0 },
    };

    for (const task of simulation.tasks) {
      for (const scene of task.scenes ?? []) {
        const record = scene.scores[0];
        if (!record) {
          continue;
        }
        const normalized = normalizeScore(record.score, record.maxScore);
        if (scene.type === SimulationSceneType.CHOICE) {
          aggregates[SimulationSceneType.CHOICE].sum += normalized;
          aggregates[SimulationSceneType.CHOICE].count += 1;
        } else if (scene.type === SimulationSceneType.CLASSIFY) {
          aggregates[SimulationSceneType.CLASSIFY].sum += normalized;
          aggregates[SimulationSceneType.CLASSIFY].count += 1;
        } else if (scene.type === SimulationSceneType.INTERACTION) {
          aggregates[SimulationSceneType.INTERACTION].sum += normalized;
          aggregates[SimulationSceneType.INTERACTION].count += 1;
        }
      }
    }

    const mcq = aggregates[SimulationSceneType.CHOICE].count
      ? Math.round(
          aggregates[SimulationSceneType.CHOICE].sum /
            aggregates[SimulationSceneType.CHOICE].count,
        )
      : null;
    const classify = aggregates[SimulationSceneType.CLASSIFY].count
      ? Math.round(
          aggregates[SimulationSceneType.CLASSIFY].sum /
            aggregates[SimulationSceneType.CLASSIFY].count,
        )
      : null;
    const call = aggregates[SimulationSceneType.INTERACTION].count
      ? Math.round(
          aggregates[SimulationSceneType.INTERACTION].sum /
            aggregates[SimulationSceneType.INTERACTION].count,
        )
      : null;

    if (mcq === null && classify === null && call === null) {
      return null;
    }

    return {
      id: simulation.id,
      label: simulation.role ?? formatter.format(simulation.createdAt),
      mcq,
      classify,
      call,
    };
  });

  return entries
    .filter((entry): entry is SessionTypePerformancePoint => Boolean(entry))
    .slice(0, 6)
    .reverse();
}

export function buildInteractionMetricAverages(
  simulations: SimulationOverviewSession[],
): InteractionMetricPoint[] {
  const aggregates = new Map<
    string,
    { label: string; sum: number; count: number }
  >();

  for (const simulation of simulations) {
    for (const task of simulation.tasks) {
      for (const scene of task.scenes ?? []) {
        if (scene.type !== SimulationSceneType.INTERACTION) {
          continue;
        }
        const record = scene.scores[0];
        if (!record?.breakdown || !isInteractionBreakdown(record.breakdown)) {
          continue;
        }

        const addMetric = (key: string, label: string, value: number) => {
          if (!Number.isFinite(value) || Number.isNaN(value)) {
            return;
          }
          const entry = aggregates.get(key);
          if (entry) {
            entry.sum += value;
            entry.count += 1;
          } else {
            aggregates.set(key, { label, sum: value, count: 1 });
          }
        };

        const scorecard = Array.isArray(record.breakdown.scorecard)
          ? record.breakdown.scorecard
          : [];
        for (const dimension of scorecard) {
          if (typeof dimension?.score !== "number" || Number.isNaN(dimension.score)) {
            continue;
          }
          const key = dimension.key ?? dimension.label ?? `metric-${aggregates.size + 1}`;
          addMetric(key, dimension.label ?? key, dimension.score);
        }

        // New interaction scoring shape fallback:
        // derive high-level metrics from turn-level audio + objective scoring.
        const turns = Array.isArray(record.breakdown.audio?.turns)
          ? record.breakdown.audio.turns
          : [];
        if (!turns.length) {
          continue;
        }

        const objectiveScores = turns
          .map((turn) => turn.turnScore?.score)
          .filter((value): value is number => typeof value === "number");
        if (objectiveScores.length) {
          const averageObjective =
            objectiveScores.reduce((sum, value) => sum + value, 0) /
            objectiveScores.length;
          addMetric("objective-alignment", "Objective Alignment", averageObjective);
        }

        const turnFinalScores = turns
          .map((turn) => turn.overallScore)
          .filter((value): value is number => typeof value === "number");
        if (turnFinalScores.length) {
          const averageFinal =
            turnFinalScores.reduce((sum, value) => sum + value, 0) /
            turnFinalScores.length;
          addMetric("turn-effectiveness", "Turn Effectiveness", averageFinal);
        }

        const completionRate =
          turns.length > 0
            ? (turns.filter((turn) => turn.status === "completed").length /
                turns.length) *
              100
            : 0;
        addMetric("turn-completion", "Turn Completion", completionRate);
      }
    }
  }

  return Array.from(aggregates.entries())
    .map(([key, value]) => ({
      key,
      metric: value.label,
      score: Math.round(value.sum / Math.max(value.count, 1)),
      count: value.count,
    }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(({ key, metric, score }) => ({ key, metric, score }));
}

const SCENE_SERIES_META: Record<SceneTypeSeriesKey, { label: string; helper: string }> = {
  mcq: { label: "MCQ (Choice)", helper: "Multiple-choice decision scenes" },
  classify: { label: "Classify", helper: "Sorting & tagging exercises" },
  call: { label: "Call (Interaction)", helper: "Live interaction run-throughs" },
};

const SCENE_TYPE_TO_SERIES_KEY: Record<SimulationSceneType, SceneTypeSeriesKey | null> = {
  [SimulationSceneType.CHOICE]: "mcq",
  [SimulationSceneType.CLASSIFY]: "classify",
  [SimulationSceneType.INTERACTION]: "call",
  [SimulationSceneType.DESCRIPTION]: null,
};

function collectSceneScoreEvents(
  simulations: SimulationOverviewSession[]
): SceneScoreEvent[] {
  const events: SceneScoreEvent[] = [];

  for (const simulation of simulations) {
    for (const task of simulation.tasks) {
      for (const scene of task.scenes ?? []) {
        const seriesKey = SCENE_TYPE_TO_SERIES_KEY[scene.type];
        if (!seriesKey) continue;
        for (const score of scene.scores ?? []) {
          const normalized = normalizeScore(score.score, score.maxScore);
          events.push({
            key: seriesKey,
            value: normalized,
            createdAt: score.createdAt,
          });
        }
      }
    }
  }

  return events.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

function normalizeScore(rawScore: number, rawMaxScore: number) {
  const score = Number(rawScore);
  const maxScore = Number(rawMaxScore) || 100;
  if (maxScore <= 0) {
    return Math.round(score);
  }
  return Math.round((score / maxScore) * 100);
}

function isInteractionBreakdown(
  value: unknown,
): value is InteractionScoreBreakdown {
  return Boolean(
    value &&
      typeof value === "object" &&
      (value as { type?: string }).type === "interaction",
  );
}
