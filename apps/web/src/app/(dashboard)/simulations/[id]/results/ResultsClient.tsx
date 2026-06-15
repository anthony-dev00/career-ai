"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Loader2,
  MessageSquare,
  Mic,
  Target,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { SectionPerformanceRadar } from "@/components/charts";
import { useSimulation } from "@/components/simulation/state/SimulationProvider";
import { sceneFallbackLabel } from "@/components/simulation/scene/SceneRenderer";
import Link from "next/link";
import {
  ResultsKpiRow,
  type ResultsKpi,
  ResultsShell,
  deriveResultsVerdict,
} from "@/components/results/ResultsShell";
import {
  HeadlineStrip,
  Panel as ScoutPanel,
  Zone,
  emojiForReaction,
} from "@/components/results/scout";
import type { MomentumStats } from "@/lib/insights/speech";
import { useCurriculumCompletionFromStorage } from "@/hooks/useCurriculumCompletion";
import { useToolSessionWrite } from "@/hooks/useToolSessionWrite";
import { cn, safeReturnTo } from "@/lib/utils";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";
import type {
  InteractionAudioTurnScore,
  InteractionScoreBreakdown,
  InteractionTurnScoreSnapshot,
  InteractionTurnScoringStreamEvent,
  SceneScoreSnapshot,
  SceneScoreStatus,
} from "@/types/simulations/scoring";
import type {
  SimulationSceneState,
  SimulationTaskState,
} from "@/types/simulations/session";

type Category = SimulationSceneState["type"];

const CATEGORY_LABEL: Record<Category, string> = {
  CHOICE: "Choice",
  CLASSIFY: "Classify",
  INTERACTION: "Interaction",
  DESCRIPTION: "Description",
};

const CATEGORY_COLORS: Record<Category, string> = {
  CHOICE: "#2563eb",
  CLASSIFY: "#0d9488",
  INTERACTION: "#7c3aed",
  DESCRIPTION: "#64748b",
};

interface SceneEntry {
  id: string;
  taskId: string;
  taskName: string | null;
  taskDescription: string | null;
  title: string;
  type: Category;
  status: SceneScoreStatus;
  scoreValue: number | null;
  snapshot: SceneScoreSnapshot | null;
  sceneCreatedAt: string;
  sceneCompletedAt: string | null;
}

interface InteractionLiveSceneState {
  turns: InteractionTurnScoreSnapshot[];
  scene: SceneScoreSnapshot | null;
  connected: boolean;
}

type InteractionLiveMap = Record<string, InteractionLiveSceneState>;

interface DetailedInteractionTurn {
  id: string;
  sequence: number;
  status: "queued" | "running" | "completed" | "failed";
  attempts: number;
  finalScore: number | null;
  llmScore: number | null;
  audioScore: number | null;
  rationale: string | null;
  transcript: string | null;
  shortDescription: string;
  nextObjective: string | null;
  completedObjectives: string[];
  suggestions: string[];
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string | null;
  audioAnalysis: Record<string, unknown> | null;
}

interface InteractionSceneSummary {
  scene: SceneEntry;
  connected: boolean;
  turns: DetailedInteractionTurn[];
  completedTurns: number;
  failedTurns: number;
  avgFinal: number | null;
  avgLlm: number | null;
  avgAudio: number | null;
  objectiveDone: number;
  objectiveTotal: number;
}

interface NumericMetric {
  key: string;
  label: string;
  score: number;
  count: number;
}

export interface ResultsInteractionTranscriptEntry {
  id: string;
  speaker: "agent" | "user";
  text: string;
  turnSequence: number;
  timestamp: number;
}

export interface ResultsClientProps {
  initialInteractionTranscripts?: Record<string, ResultsInteractionTranscriptEntry[]>;
  initialInteractionTurnScores?: Record<string, InteractionTurnScoreSnapshot[]>;
}

interface SceneDurationPoint {
  sceneId: string;
  sceneTitle: string;
  category: Category;
  categoryLabel: string;
  x: number;
  seconds: number;
  logSeconds: number;
}

interface CategoryRobustStats {
  category: Category;
  label: string;
  count: number;
  medianSec: number;
  q1Sec: number;
  q3Sec: number;
  iqrSec: number;
}

interface ResponseLatencyPoint {
  sceneId: string;
  sceneLabel: string;
  turn: number;
  seconds: number;
  logSeconds: number;
}

interface ResponseLatencySeries {
  sceneId: string;
  sceneLabel: string;
  color: string;
  points: ResponseLatencyPoint[];
}

const fmtDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const INTERACTION_SERIES_COLORS = [
  "#7c3aed",
  "#6d28d9",
  "#8b5cf6",
  "#9333ea",
  "#a855f7",
  "#7e22ce",
];

export function ResultsClient({
  initialInteractionTranscripts = {},
  initialInteractionTurnScores = {},
}: ResultsClientProps = {}) {
  const { state, scoring, enableScoringStream } = useSimulation();
  useCurriculumCompletionFromStorage(state.session.id);
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const [curriculumSessionContext, setCurriculumSessionContext] = useState<{
    curriculumClassId: string;
    curriculumLessonId: string;
  } | null>(null);

  useEffect(() => {
    if (!state.session.id) return;
    try {
      const raw = window.sessionStorage.getItem(`curriculum:${state.session.id}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        curriculumClassId?: string;
        curriculumLessonId?: string;
        returnTo?: string;
      };
      if (parsed.curriculumClassId && parsed.curriculumLessonId) {
        setCurriculumSessionContext({
          curriculumClassId: parsed.curriculumClassId,
          curriculumLessonId: parsed.curriculumLessonId,
        });
      }
      setReturnTo(safeReturnTo(parsed.returnTo ?? null));
    } catch {
      // Ignore invalid data
    }
  }, [state.session.id]);

  const [interactionLive, setInteractionLive] = useState<InteractionLiveMap>(() => {
    const seed: InteractionLiveMap = {};
    for (const [sceneId, turns] of Object.entries(initialInteractionTurnScores)) {
      seed[sceneId] = {
        turns: turns.slice().sort((a, b) => a.sequence - b.sequence),
        scene: null,
        connected: false,
      };
    }
    return seed;
  });

  useEffect(() => {
    enableScoringStream();
  }, [enableScoringStream]);

  const interactionSceneIds = useMemo(
    () =>
      state.tasks
        .flatMap((task) => task.scenes)
        .filter((scene) => scene.type === "INTERACTION")
        .map((scene) => scene.id),
    [state.tasks],
  );

  const interactionSceneKey = interactionSceneIds.join("|");

  useEffect(() => {
    if (!interactionSceneIds.length) {
      return;
    }

    const sources = interactionSceneIds.map((sceneId) => {
      const source = new EventSource(
        `/api/simulations/scenes/interaction-scene/score?sceneId=${sceneId}`,
      );

      source.onopen = () => {
        setInteractionLive((prev) => ({
          ...prev,
          [sceneId]: {
            turns: prev[sceneId]?.turns ?? [],
            scene: prev[sceneId]?.scene ?? null,
            connected: true,
          },
        }));
      };

      source.addEventListener("snapshot", (event) => {
        try {
          const payload = JSON.parse(
            (event as MessageEvent).data,
          ) as InteractionTurnScoringStreamEvent;
          if (payload.type !== "snapshot") {
            return;
          }
          setInteractionLive((prev) => ({
            ...prev,
            [sceneId]: {
              turns: payload.turns.slice().sort((a, b) => a.sequence - b.sequence),
              scene: payload.scene,
              connected: true,
            },
          }));
        } catch {
        }
      });

      source.addEventListener("turn-update", (event) => {
        try {
          const payload = JSON.parse(
            (event as MessageEvent).data,
          ) as InteractionTurnScoringStreamEvent;
          if (payload.type !== "turn-update") {
            return;
          }
          setInteractionLive((prev) => {
            const current = prev[sceneId] ?? {
              turns: [],
              scene: null,
              connected: true,
            };
            return {
              ...prev,
              [sceneId]: {
                ...current,
                turns: upsertTurn(current.turns, payload.turn),
                connected: true,
              },
            };
          });
        } catch {
        }
      });

      source.addEventListener("scene-update", (event) => {
        try {
          const payload = JSON.parse(
            (event as MessageEvent).data,
          ) as InteractionTurnScoringStreamEvent;
          if (payload.type !== "scene-update") {
            return;
          }
          setInteractionLive((prev) => {
            const current = prev[sceneId] ?? {
              turns: [],
              scene: null,
              connected: true,
            };
            return {
              ...prev,
              [sceneId]: {
                ...current,
                scene: payload.scene,
                connected: true,
              },
            };
          });
        } catch {
        }
      });

      source.onerror = () => {
        setInteractionLive((prev) => ({
          ...prev,
          [sceneId]: {
            turns: prev[sceneId]?.turns ?? [],
            scene: prev[sceneId]?.scene ?? null,
            connected: false,
          },
        }));
      };

      return source;
    });

    return () => {
      sources.forEach((source) => source.close());
    };
  }, [interactionSceneIds, interactionSceneKey]);

  const sceneSnapshots = useMemo(() => {
    const merged: Record<string, SceneScoreSnapshot> = {
      ...scoring.scenes,
    };
    for (const [sceneId, live] of Object.entries(interactionLive)) {
      if (live.scene) {
        merged[sceneId] = live.scene;
      }
    }
    return merged;
  }, [scoring.scenes, interactionLive]);

  const scenes = useMemo(
    () => buildSceneEntries(state.tasks, sceneSnapshots),
    [state.tasks, sceneSnapshots],
  );

  const interactionSummaries = useMemo(
    () => buildInteractionSceneSummaries(scenes, interactionLive),
    [scenes, interactionLive],
  );

  const overallScore = useMemo(() => {
    if (typeof scoring.overallScore === "number") {
      return Math.round(scoring.overallScore);
    }
    const scored = scenes.filter((scene) => typeof scene.scoreValue === "number");
    if (!scored.length) {
      return null;
    }
    const avg =
      scored.reduce((sum, scene) => sum + (scene.scoreValue ?? 0), 0) / scored.length;
    return Math.round(avg);
  }, [scenes, scoring.overallScore]);

  // ── Tool-session COMPLETED write ──
  const writeToolSession = useToolSessionWrite();
  const completedRef = useRef(false);
  const [toolSessionWriteError, setToolSessionWriteError] = useState<string | null>(null);

  useEffect(() => {
    if (!curriculumSessionContext || completedRef.current) return;
    if (typeof overallScore !== "number") return;

    const write = async () => {
      try {
        await writeToolSession(
          curriculumSessionContext.curriculumClassId,
          curriculumSessionContext.curriculumLessonId,
          {
            toolType: "WORK_SIMULATION",
            sessionId: state.session.id,
            status: "COMPLETED",
            score: overallScore,
            completedAt: new Date().toISOString(),
          },
        );
        completedRef.current = true;
      } catch (err) {
        completedRef.current = false;
        setToolSessionWriteError(
          err instanceof Error ? err.message : "Failed to save simulation score",
        );
      }
    };

    void write();
  }, [curriculumSessionContext, overallScore, state.session.id, writeToolSession]);

  const completedScenes = scenes.filter((scene) => scene.status === "completed").length;
  const interactionSceneCount = scenes.filter(
    (scene) => scene.type === "INTERACTION",
  ).length;
  const sceneScoreTiles = scenes
    .filter((scene) => scene.type !== "DESCRIPTION")
    .map((scene) => ({
      id: scene.id,
      label: `${CATEGORY_LABEL[scene.type]} · ${scene.title}`,
      score: scene.scoreValue,
      status: scene.status,
      color: CATEGORY_COLORS[scene.type],
    }));

  const sceneTrendData = useMemo(() => {
    const ordered = scenes
      .slice()
      .sort((a, b) => toMillis(a.sceneCreatedAt) - toMillis(b.sceneCreatedAt));

    return ordered.map((scene, index) => ({
      point: `S${index + 1}`,
      choice: scene.type === "CHOICE" ? scene.scoreValue : null,
      classify: scene.type === "CLASSIFY" ? scene.scoreValue : null,
      interaction: scene.type === "INTERACTION" ? scene.scoreValue : null,
      description: scene.type === "DESCRIPTION" ? scene.scoreValue : null,
      label: scene.title,
    }));
  }, [scenes]);

  const sceneTypeBarData = useMemo(() => {
    return (["CHOICE", "CLASSIFY", "INTERACTION", "DESCRIPTION"] as Category[]).map(
      (type) => {
        const items = scenes.filter((scene) => scene.type === type);
        const scored = items.filter((scene) => typeof scene.scoreValue === "number");
        const avg = scored.length
          ? Math.round(
              scored.reduce((sum, scene) => sum + (scene.scoreValue ?? 0), 0) /
                scored.length,
            )
          : 0;
        return {
          type: CATEGORY_LABEL[type],
          score: avg,
          total: items.length,
          color: CATEGORY_COLORS[type],
        };
      },
    );
  }, [scenes]);

  const radarData = useMemo(
    () =>
      sceneTypeBarData
        .filter((entry) => entry.total > 0)
        .map((entry) => ({
          section: entry.type,
          score: entry.score,
          improvement: Math.max(0, 100 - entry.score),
          trend: "stable" as const,
        })),
    [sceneTypeBarData],
  );

  const interactionMetricData = useMemo(
    () => collectInteractionMetrics(interactionSummaries),
    [interactionSummaries],
  );

  const sceneDurationData = useMemo(
    () => buildSceneDurationData(scenes),
    [scenes],
  );

  const responseLatencyData = useMemo(
    () =>
      buildResponseLatencyData({
        interactionSummaries,
        interactionLive,
        transcriptsByScene: initialInteractionTranscripts,
      }),
    [interactionSummaries, interactionLive, initialInteractionTranscripts],
  );

  const scoredSceneCount = sceneScoreTiles.filter(
    (tile) => typeof tile.score === "number",
  ).length;

  const tileScores = sceneScoreTiles
    .map((tile) => (typeof tile.score === "number" ? tile.score : null))
    .filter((s): s is number => s !== null);
  const bestSceneScore = tileScores.length > 0 ? Math.max(...tileScores) : null;
  const weakestTile = tileScores.length > 0
    ? sceneScoreTiles
        .filter((t) => typeof t.score === "number")
        .sort((a, b) => (a.score as number) - (b.score as number))[0]
    : null;
  const strongestTile = tileScores.length > 0
    ? sceneScoreTiles
        .filter((t) => typeof t.score === "number")
        .sort((a, b) => (b.score as number) - (a.score as number))[0]
    : null;

  const { verdict, helper } = deriveResultsVerdict({
    score: typeof overallScore === "number" ? overallScore : null,
    delta: null,
    module: "simulations",
    firstRun: scoredSceneCount <= 1,
    strongest: strongestTile?.label.toLowerCase(),
    weakest: weakestTile?.label.toLowerCase(),
  });

  const shellKpis: ResultsKpi[] = [
    { label: "Scenes", value: scenes.length },
    {
      label: "Completed",
      value: `${completedScenes}/${scenes.length || 0}`,
      tone:
        scenes.length === 0
          ? "neutral"
          : completedScenes === scenes.length
            ? "good"
            : "neutral",
    },
    {
      label: "Interaction scenes",
      value: interactionSceneCount,
      hint:
        interactionSceneCount === 0 ? "none" : "live calls scored",
    },
    {
      label: "Best scene",
      value: bestSceneScore === null ? "—" : `${bestSceneScore}/100`,
      hint: bestSceneScore !== null && strongestTile ? strongestTile.label : undefined,
      tone: "neutral",
    },
  ];

  const takeaway: string[] = [];
  if (weakestTile && typeof weakestTile.score === "number" && weakestTile.score < 60) {
    takeaway.push(
      `${weakestTile.label} pulled the overall down (${weakestTile.score}/100) — drill this scene type before your next run.`,
    );
  }
  if (strongestTile && typeof strongestTile.score === "number" && strongestTile.score >= 75) {
    takeaway.push(
      `${strongestTile.label} carried this run (${strongestTile.score}/100). Repeat what's working.`,
    );
  }
  if (completedScenes < scenes.length) {
    takeaway.push(
      `${scenes.length - completedScenes} scene${scenes.length - completedScenes === 1 ? "" : "s"} unfinished — complete them for a full picture.`,
    );
  }
  if (toolSessionWriteError) {
    takeaway.push(`Save error: ${toolSessionWriteError}`);
  }

  // Shift report layout uses the cv-report design system. Existing chart-heavy
  // panels move into a collapsed "instructor view" so kids see one verdict
  // first, full data on demand.
  const emoji = emojiForReaction(
    typeof overallScore === "number" ? overallScore : null,
    false, // isPersonalBest — sim doesn't track yet
    scoredSceneCount <= 1,
    null, // delta vs avg — sim doesn't track yet
  );
  const safeMomentum: MomentumStats = {
    streakDays: 0,
    runsThisWeek: 0,
    totalRuns: 1,
  };

  // Tasks-today checklist data
  const taskRows = state.tasks.map((task) => {
    const sceneScores = task.scenes
      .map((scene) => sceneSnapshots[scene.id]?.score)
      .filter((s): s is number => typeof s === "number");
    const avg =
      sceneScores.length > 0
        ? Math.round(
            sceneScores.reduce((sum, v) => sum + v, 0) / sceneScores.length,
          )
        : null;
    const totalScenes = task.scenes.length;
    const completedScenesForTask = task.scenes.filter(
      (s) => sceneSnapshots[s.id]?.status === "completed",
    ).length;
    const statusLabel =
      totalScenes === 0
        ? "no scenes"
        : completedScenesForTask === totalScenes
          ? "completed"
          : completedScenesForTask === 0
            ? "not started"
            : `${completedScenesForTask}/${totalScenes} done`;
    return {
      id: task.id,
      label: task.name ?? `Task`,
      avg,
      statusLabel,
      isDone: totalScenes > 0 && completedScenesForTask === totalScenes,
    };
  });

  // Wins and fixes derived from scored scenes
  const scoredScenes = scenes.filter(
    (s): s is SceneEntry & { scoreValue: number } =>
      typeof s.scoreValue === "number",
  );
  const wins = scoredScenes
    .filter((s) => s.scoreValue >= 75)
    .sort((a, b) => b.scoreValue - a.scoreValue)
    .slice(0, 3);
  const fixes = scoredScenes
    .filter((s) => s.scoreValue < 60)
    .sort((a, b) => a.scoreValue - b.scoreValue)
    .slice(0, 2);

  const shiftStartedAt = state.session.createdAt ?? new Date().toISOString();

  return (
    <div
      className="flex h-full min-h-0 w-full flex-1"
      data-tour="simulation-results"
    >
      <ResultsShell variant="contained">
        {/* 1. HEADLINE — score + verdict + meta + file (reused from cv-report) */}
        <Zone index={0}>
          <HeadlineStrip
            score={typeof overallScore === "number" ? overallScore : null}
            emoji={emoji}
            verdict={verdict}
            helper={helper}
            fileName={state.session.name ?? state.session.role ?? "Simulation"}
            createdAt={shiftStartedAt}
            sectionsPresent={completedScenes}
            totalSections={scenes.length}
            sectionsLabel={
              scenes.length === 1 ? "scene completed" : "scenes completed"
            }
            momentum={safeMomentum}
            isPersonalBest={false}
            delta={null}
            backHref={`/simulations/${state.session.id}`}
          />
        </Zone>

        {toolSessionWriteError ? (
          <Zone index={1}>
            <ScoutPanel title="Save error" tone="danger">
              <p className="text-[14px] text-[#A8323F]">
                Failed to save simulation score: {toolSessionWriteError}
              </p>
            </ScoutPanel>
          </Zone>
        ) : null}

        {/* 2. TASKS TODAY — checklist with avg score per task */}
        <Zone index={2}>
          <ScoutPanel
            title="Tasks today"
            subtitle={`${completedScenes} of ${scenes.length} scene${scenes.length === 1 ? "" : "s"} completed.`}
          >
            {taskRows.length === 0 ? (
              <p className="text-[14px] text-[#6B7280]">
                Tasks will appear once your shift starts.
              </p>
            ) : (
              <ul className="divide-y divide-[#E8EAEC]">
                {taskRows.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden
                        className={cn(
                          "flex size-7 shrink-0 items-center justify-center rounded-full text-[14px] font-bold",
                          row.isDone
                            ? "bg-[#E4F2E8] text-[#0B7B3E]"
                            : "bg-[#EDEEF0] text-[#6B7280]",
                        )}
                      >
                        {row.isDone ? <CheckCircle2 className="size-4" /> : "·"}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold text-[#2D3B45]">
                          {row.label}
                        </p>
                        <p className="text-[13px] text-[#6B7280]">
                          {row.statusLabel}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      {typeof row.avg === "number" ? (
                        <span
                          className="inline-flex items-center rounded-full px-3 py-1 text-[14px] font-semibold tabular-nums"
                          style={{
                            color:
                              row.avg >= 70
                                ? "#0B7B3E"
                                : row.avg >= 45
                                  ? "#CF4A00"
                                  : "#C7000A",
                            backgroundColor:
                              row.avg >= 70
                                ? "#E4F2E81A"
                                : row.avg >= 45
                                  ? "#FFEDDA"
                                  : "#FCE4E5",
                          }}
                        >
                          {row.avg}/100
                        </span>
                      ) : (
                        <span className="text-[13px] text-[#9AA3AD]">
                          Not scored
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ScoutPanel>
        </Zone>

        {/* 3. COACH'S NOTE — the takeaway voice */}
        {takeaway.length > 0 ? (
          <Zone index={3}>
            <ScoutPanel
              title="Your coach's note"
              subtitle="One paragraph from your manager about how the shift went."
            >
              <ul className="space-y-2">
                {takeaway.map((line, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-3 text-[15px] leading-relaxed text-[#2D3B45]"
                  >
                    <span aria-hidden className="mt-1 text-[#0056D2]">
                      →
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </ScoutPanel>
          </Zone>
        ) : null}

        {/* 4. WINS — what you did well */}
        {wins.length > 0 ? (
          <Zone index={4}>
            <ScoutPanel
              title="What you did well"
              badge={String(wins.length)}
              subtitle="Repeat these next shift."
            >
              <ol className="space-y-2">
                {wins.map((scene, i) => (
                  <li
                    key={scene.id}
                    className="flex items-start gap-3 rounded-lg border border-[#A8DFB4] bg-[#E4F2E8] p-4"
                  >
                    <span
                      aria-hidden
                      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#0B7B3E] text-[13px] font-bold text-white"
                    >
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-[#2D3B45]">
                        {scene.title}
                      </p>
                      <p className="text-[13px] text-[#0B7B3E]">
                        {CATEGORY_LABEL[scene.type]} · {scene.scoreValue}/100
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </ScoutPanel>
          </Zone>
        ) : null}

        {/* 5. FIXES — what to try next time */}
        {fixes.length > 0 ? (
          <Zone index={5}>
            <ScoutPanel
              title="What to try next time"
              badge={String(fixes.length)}
              subtitle="Focus on these for your next shift."
            >
              <ol className="space-y-2">
                {fixes.map((scene, i) => (
                  <li
                    key={scene.id}
                    className="flex items-start gap-3 rounded-lg border border-[#F4C4C7] bg-[#FCE4E5] p-4"
                  >
                    <span
                      aria-hidden
                      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#C7000A] text-[13px] font-bold text-white"
                    >
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-[#2D3B45]">
                        {scene.title}
                      </p>
                      <p className="text-[13px] text-[#A8323F]">
                        {CATEGORY_LABEL[scene.type]} · {scene.scoreValue}/100
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </ScoutPanel>
          </Zone>
        ) : null}

        {/* 6. TRY AGAIN — primary CTAs */}
        <Zone index={6}>
          <ScoutPanel>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[15px] text-[#6B7280]">
                Two shifts a week beats one long session. Pick a weak scene and
                run it again.
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/simulations/${state.session.id}`}
                  className="inline-flex items-center rounded-md border border-[#E8EAEC] bg-white px-4 py-2 text-[14px] font-semibold text-[#2D3B45] transition-colors hover:bg-[#F8F9FA]"
                >
                  Replay this shift
                </Link>
                {returnTo ? (
                  <Link
                    href={returnTo}
                    className="inline-flex items-center rounded-md border border-[#E8EAEC] bg-white px-4 py-2 text-[14px] font-semibold text-[#2D3B45] transition-colors hover:bg-[#F8F9FA]"
                  >
                    Back to lesson
                  </Link>
                ) : null}
                <Link
                  href="/simulations/new"
                  className="inline-flex items-center rounded-md bg-[#0056D2] px-4 py-2 text-[14px] font-semibold text-white transition-colors hover:bg-[#003E9C]"
                >
                  Try a new shift
                </Link>
              </div>
            </div>
          </ScoutPanel>
        </Zone>

        {/* 7. INSTRUCTOR VIEW — every chart + drilldown, collapsed by default */}
        <Zone index={7}>
          <details className="overflow-hidden rounded-lg border border-[#E8EAEC] bg-white">
            <summary className="cursor-pointer list-none px-6 py-4 text-[15px] font-semibold text-[#2D3B45] hover:bg-[#F8F9FA]">
              Show all metrics (instructor view)
              <span className="ml-2 text-[13px] font-normal text-[#6B7280]">
                — raw scoring, charts, per-turn breakdown
              </span>
            </summary>
            <div className="border-t border-[#E8EAEC] p-6">

      <main className="space-y-6">

        {/* Scene-by-scene tiles (was top-level) */}
        <section>
          <h3 className="text-[16px] font-semibold text-[#2D3B45]">
            Scene-by-scene score
          </h3>
          <p className="mt-1 text-[13px] text-[#6B7280]">
            Each scored scene with its category and current status.
          </p>
          {sceneScoreTiles.length === 0 ? (
            <p className="mt-3 text-[13px] text-[#6B7780]">
              No scored scenes yet.
            </p>
          ) : (
            <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {sceneScoreTiles.map((tile) => (
                <div
                  key={tile.id}
                  className="rounded-[4px] border border-[#E8EAEC] bg-white px-3 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="line-clamp-1 text-[12px] font-semibold text-[#2D3B45]">
                      {tile.label}
                    </p>
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: tile.color }}
                    />
                  </div>
                  <p className="mt-1 text-[16px] font-semibold tabular-nums text-[#2D3B45]">
                    {typeof tile.score === "number" ? `${tile.score}/100` : "Pending"}
                  </p>
                  <p className="text-[11px] text-[#6B7780]">{readableStatus(tile.status)}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* KPI row (was top-level) */}
        <ResultsKpiRow kpis={shellKpis} />

        <section className="space-y-4">
          <Panel>
            <PanelHeading
              title="Interaction Scene Scoring"
              subtitle="Per interaction scene metrics from turn-level LLM/audio scoring and objective progress."
            />
            {!interactionSummaries.length ? (
              <PanelEmpty text="No interaction scenes found in this simulation." />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {interactionSummaries.map((summary) => (
                  <div
                    key={summary.scene.id}
                    className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#0f172a]">
                          {summary.scene.title}
                        </p>
                        <p className="mt-1 text-xs text-[#64748b]">
                          {summary.connected ? "Live stream connected" : "Stream reconnecting"}
                        </p>
                      </div>
                      <StatusPill status={summary.scene.status} />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <SmallMetric label="Turns" value={`${summary.turns.length}`} icon={<MessageSquare className="h-3.5 w-3.5" />} />
                      <SmallMetric label="Completed" value={`${summary.completedTurns}`} icon={<CheckCircle2 className="h-3.5 w-3.5" />} />
                      <SmallMetric label="Failed" value={`${summary.failedTurns}`} icon={<CircleAlert className="h-3.5 w-3.5" />} />
                      <SmallMetric label="Objective" value={`${summary.objectiveDone}/${Math.max(summary.objectiveTotal, 1)}`} icon={<Target className="h-3.5 w-3.5" />} />
                      <SmallMetric label="Avg final" value={summary.avgFinal === null ? "-" : `${summary.avgFinal}`} icon={<Mic className="h-3.5 w-3.5" />} />
                      <SmallMetric label="Avg LLM/audio" value={`${summary.avgLlm ?? "-"}/${summary.avgAudio ?? "-"}`} icon={<ArrowUpRight className="h-3.5 w-3.5" />} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </section>

        <section className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <PanelHeading
              title="Scene progression (trendline)"
              subtitle="Graph 1: multi-line trend by scene type across this simulation run."
            />
            {sceneTrendData.length ? (
              <MultiSceneTypeTrendChart data={sceneTrendData} />
            ) : (
              <PanelEmpty text="No scored scenes yet." />
            )}
          </Panel>

          <Panel>
            <PanelHeading
              title="Scene type averages"
              subtitle="Graph 2: average score bar chart for each scene type."
            />
            <SceneTypeAverageBarChart data={sceneTypeBarData} />
          </Panel>

          <Panel>
            <PanelHeading
              title="Scene completion time"
              subtitle="Graph 3: scene completion durations by type with log-scaled plotting and median/IQR stats."
            />
            {sceneDurationData.points.length ? (
              <SceneCompletionTimeChart
                points={sceneDurationData.points}
                stats={sceneDurationData.stats}
              />
            ) : (
              <PanelEmpty text="No completed scene durations yet." />
            )}
          </Panel>

          <Panel>
            <PanelHeading
              title="Category profile"
              subtitle="Radar profile across scene categories."
            />
            {radarData.length ? (
              <SectionPerformanceRadar data={radarData} height={290} />
            ) : (
              <PanelEmpty text="Radar profile appears once scoring starts." />
            )}
          </Panel>

          <Panel className="xl:col-span-2">
            <PanelHeading
              title="Interaction speech metrics"
              subtitle="Graph 4-N: aggregated metrics parsed from interaction audio analysis and scoring dimensions."
            />
            {interactionMetricData.length ? (
              <InteractionMetricsBarChart data={interactionMetricData} />
            ) : (
              <PanelEmpty text="No numeric interaction speech metrics available yet." />
            )}
          </Panel>

          <Panel className="xl:col-span-2">
            <PanelHeading
              title="Per-response timing in call scenes"
              subtitle="Graph N+1: previous agent turn to current user turn latency, log-scaled for skewed response times."
            />
            {responseLatencyData.series.length ? (
              <InteractionResponseLatencyChart
                series={responseLatencyData.series}
                globalStats={responseLatencyData.globalStats}
              />
            ) : (
              <PanelEmpty text="Per-response timing appears after interaction transcripts are available." />
            )}
          </Panel>
        </section>

        <section className="space-y-4">
          {interactionSummaries.map((summary) => (
            <Panel key={summary.scene.id}>
              <PanelHeading
                title={`${summary.scene.title} · Transcript & Turn Scores`}
                subtitle="Turn transcript, short description, objective context, and metric scores for each response."
              />
              {!summary.turns.length ? (
                <PanelEmpty text="Turn-level data will appear once this interaction scene has user speech turns." />
              ) : (
                <div className="grid gap-3">
                  {summary.turns.map((turn) => (
                    <div
                      key={turn.id}
                      className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full border border-[#cbd5e1] bg-white px-2.5 py-1 text-xs font-semibold text-[#334155]">
                            Turn {turn.sequence}
                          </span>
                          <TurnStatusBadge status={turn.status} />
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          <TurnMetricBadge label="Final" value={turn.finalScore} />
                          <TurnMetricBadge label="LLM" value={turn.llmScore} />
                          <TurnMetricBadge label="Audio" value={turn.audioScore} />
                        </div>
                      </div>

                      <p className="mt-2 text-sm text-[#0f172a]">
                        {turn.transcript?.trim().length
                          ? turn.transcript
                          : "Transcript unavailable for this turn."}
                      </p>
                      {turn.rationale ? (
                        <p className="mt-2 rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-xs leading-relaxed text-[#334155]">
                          <span className="font-semibold text-[#0f172a]">Rationale: </span>
                          {turn.rationale}
                        </p>
                      ) : (
                        <p className="mt-2 text-xs text-[#64748b]">{turn.shortDescription}</p>
                      )}
                      {turn.suggestions.length > 0 ? (
                        <ul className="mt-2 space-y-1">
                          {turn.suggestions.map((s, i) => (
                            <li
                              key={`${turn.id}-sugg-${i}`}
                              className="rounded-md border border-[#bfdbfe] bg-[#eff6ff] px-3 py-1.5 text-xs leading-snug text-[#1e3a8a]"
                            >
                              <span className="font-semibold">Tip: </span>
                              {s}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {turn.error ? (
                        <p className="mt-2 rounded-md border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-xs text-[#991b1b]">
                          <span className="font-semibold">Error: </span>
                          {turn.error}
                        </p>
                      ) : null}

                      <div className="mt-2 flex flex-wrap gap-2 text-xs">
                        {turn.nextObjective ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-1 text-[#1e3a8a]">
                            <MessageSquare className="h-3.5 w-3.5" />
                            Next: {turn.nextObjective}
                          </span>
                        ) : null}
                        {turn.completedObjectives.map((objective) => (
                          <span
                            key={`${turn.id}-${objective}`}
                            className="inline-flex rounded-full border border-[#bbf7d0] bg-[#f0fdf4] px-2.5 py-1 text-[#15803d]"
                          >
                            Done: {objective}
                          </span>
                        ))}
                        {turn.attempts > 1 ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#fed7aa] bg-[#fff7ed] px-2.5 py-1 text-[#9a3412]">
                            {turn.attempts} attempt{turn.attempts === 1 ? "" : "s"}
                          </span>
                        ) : null}
                        {turn.startedAt && turn.completedAt ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#cbd5e1] bg-white px-2.5 py-1 text-[#475569]">
                            <Clock3 className="h-3.5 w-3.5" />
                            {Math.max(
                              0,
                              Math.round(
                                (new Date(turn.completedAt).getTime() -
                                  new Date(turn.startedAt).getTime()) /
                                  1000,
                              ),
                            )}
                            s
                          </span>
                        ) : turn.updatedAt ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#cbd5e1] bg-white px-2.5 py-1 text-[#475569]">
                            <Clock3 className="h-3.5 w-3.5" />
                            {fmtDate.format(new Date(turn.updatedAt))}
                          </span>
                        ) : null}
                      </div>
                      {turn.audioAnalysis && Object.keys(turn.audioAnalysis).length > 0 ? (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-wide text-[#64748b] hover:text-[#0f172a]">
                            Audio analysis ({Object.keys(turn.audioAnalysis).length} fields)
                          </summary>
                          <pre className="mt-2 max-h-64 overflow-auto rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-[11px] leading-relaxed text-[#334155]">
                            {JSON.stringify(turn.audioAnalysis, null, 2)}
                          </pre>
                        </details>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          ))}
        </section>
      </main>

            </div>
          </details>
        </Zone>
      </ResultsShell>
      <ModuleTourWrapper moduleId="simulation" enabled={true} />
    </div>
  );
}

function MultiSceneTypeTrendChart({
  data,
}: {
  data: Array<{
    point: string;
    choice: number | null;
    classify: number | null;
    interaction: number | null;
    description: number | null;
    label: string;
  }>;
}) {
  return (
    <div className="h-75 w-full">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 12, right: 20, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="point" tick={{ fontSize: 12, fill: "#475569" }} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: "#475569" }} />
          <Tooltip
            formatter={(value) =>
              typeof value === "number" ? `${value}/100` : "-"
            }
          />
          <Legend />
          <Line type="monotone" dataKey="choice" name="Choice" stroke={CATEGORY_COLORS.CHOICE} strokeWidth={2.5} connectNulls />
          <Line type="monotone" dataKey="classify" name="Classify" stroke={CATEGORY_COLORS.CLASSIFY} strokeWidth={2.5} connectNulls />
          <Line type="monotone" dataKey="interaction" name="Interaction" stroke={CATEGORY_COLORS.INTERACTION} strokeWidth={2.5} connectNulls />
          <Line type="monotone" dataKey="description" name="Description" stroke={CATEGORY_COLORS.DESCRIPTION} strokeWidth={2.5} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function SceneTypeAverageBarChart({
  data,
}: {
  data: Array<{ type: string; score: number; total: number; color: string }>;
}) {
  return (
    <div className="h-75 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 12, right: 20, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="type" tick={{ fontSize: 12, fill: "#475569" }} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: "#475569" }} />
          <Tooltip
            formatter={(value: number, _name: string, item: { payload?: { total: number } }) => [
              `${value}/100`,
              `${item.payload?.total ?? 0} scene(s)`,
            ]}
          />
          <Bar dataKey="score" radius={[6, 6, 0, 0]}>
            {data.map((entry) => (
              <Cell key={entry.type} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function InteractionMetricsBarChart({ data }: { data: NumericMetric[] }) {
  return (
    <div className="h-90 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 12, right: 24, left: 0, bottom: 48 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis
            dataKey="label"
            angle={-20}
            textAnchor="end"
            interval={0}
            height={72}
            tick={{ fontSize: 11, fill: "#475569" }}
          />
          <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: "#475569" }} />
          <Tooltip
            formatter={(value: number, _name: string, item: { payload?: { count: number } }) => [
              `${value}/100`,
              `samples: ${item.payload?.count ?? 0}`,
            ]}
          />
          <Bar dataKey="score" fill="#1e3a8a" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function SceneCompletionTimeChart({
  points,
  stats,
}: {
  points: SceneDurationPoint[];
  stats: CategoryRobustStats[];
}) {
  const scatterData = points.map((point) => ({
    ...point,
    color: CATEGORY_COLORS[point.category],
  }));
  const medianData = stats.map((entry) => ({
    x: categoryOrder(entry.category),
    logSeconds: logSeconds(entry.medianSec),
    seconds: entry.medianSec,
    label: entry.label,
  }));
  const maxLogSeconds = points.length
    ? Math.max(...points.map((point) => point.logSeconds), ...medianData.map((point) => point.logSeconds))
    : 1;
  const yTicks = buildLogTicks(maxLogSeconds);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {stats.map((entry) => (
          <TimeStatChip
            key={entry.category}
            label={entry.label}
            color={CATEGORY_COLORS[entry.category]}
            count={entry.count}
            medianSec={entry.medianSec}
            iqrSec={entry.iqrSec}
          />
        ))}
      </div>
      <div className="overflow-x-auto">
        <div className="h-85 min-w-190 w-full">
          <ResponsiveContainer>
            <ComposedChart
              data={scatterData}
              margin={{ top: 12, right: 16, left: 24, bottom: 34 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="x"
                type="number"
                domain={[-0.5, 3.5]}
                allowDecimals={false}
                ticks={[0, 1, 2, 3]}
                tickFormatter={(value) => CATEGORY_LABEL[fromCategoryOrder(value) ?? "CHOICE"]}
                tick={{ fontSize: 12, fill: "#475569" }}
                label={{ value: "Scene Type", position: "insideBottom", offset: -6 }}
              />
              <YAxis
                dataKey="logSeconds"
                type="number"
                domain={[0, Math.max(1, maxLogSeconds + 0.2)]}
                ticks={yTicks}
                tickFormatter={(value) => formatDurationShort(expSeconds(value))}
                tick={{ fontSize: 12, fill: "#475569" }}
                label={{
                  value: "Time (seconds, log scale)",
                  angle: -90,
                  position: "insideLeft",
                  style: { textAnchor: "middle" },
                }}
              />
              <Tooltip
                formatter={(_value, _name, item) => {
                  const seconds = Number(item?.payload?.seconds ?? 0);
                  const label = String(item?.payload?.sceneTitle ?? item?.payload?.label ?? "Value");
                  return [formatDurationShort(seconds), label];
                }}
              />
              <Scatter data={scatterData} dataKey="logSeconds" fill="#334155">
                {scatterData.map((point) => (
                  <Cell key={point.sceneId} fill={point.color} />
                ))}
              </Scatter>
              <Line
                data={medianData}
                dataKey="logSeconds"
                name="Median"
                stroke="#0f172a"
                strokeWidth={1.8}
                dot={{ r: 4, fill: "#0f172a", strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function InteractionResponseLatencyChart({
  series,
  globalStats,
}: {
  series: ResponseLatencySeries[];
  globalStats: { count: number; medianSec: number; p75Sec: number; p95Sec: number; maxSec: number };
}) {
  const turnSet = new Set<number>();
  for (const item of series) {
    for (const point of item.points) {
      turnSet.add(point.turn);
    }
  }
  const turns = Array.from(turnSet).sort((a, b) => a - b);
  const rowMap = new Map<number, Record<string, number | string | null>>();
  for (const turn of turns) {
    rowMap.set(turn, { turn, label: `Turn ${turn}` });
  }
  for (const item of series) {
    for (const point of item.points) {
      const row = rowMap.get(point.turn);
      if (!row) continue;
      row[item.sceneId] = point.logSeconds;
      row[`${item.sceneId}__raw`] = point.seconds;
    }
  }
  const chartData = turns
    .map((turn) => rowMap.get(turn))
    .filter((row): row is Record<string, number | string | null> => Boolean(row));
  const allLogSeconds = series.flatMap((item) => item.points.map((point) => point.logSeconds));
  const yTicks = buildLogTicks(Math.max(...allLogSeconds, 1));

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <LatencyStatCard label="Samples" value={String(globalStats.count)} />
        <LatencyStatCard label="Median" value={formatDurationShort(globalStats.medianSec)} />
        <LatencyStatCard label="P75" value={formatDurationShort(globalStats.p75Sec)} />
        <LatencyStatCard label="P95" value={formatDurationShort(globalStats.p95Sec)} />
        <LatencyStatCard label="Max" value={formatDurationShort(globalStats.maxSec)} />
      </div>
      <div className="overflow-x-auto">
        <div className="h-90 min-w-190 w-full">
          <ResponsiveContainer>
            <LineChart data={chartData} margin={{ top: 12, right: 20, left: 24, bottom: 34 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="turn"
                type="number"
                allowDecimals={false}
                tick={{ fontSize: 12, fill: "#475569" }}
                label={{ value: "User Turn Sequence", position: "insideBottom", offset: -6 }}
              />
              <YAxis
                type="number"
                domain={[0, "dataMax + 0.2"]}
                ticks={yTicks}
                tickFormatter={(value) => formatDurationShort(expSeconds(value))}
                tick={{ fontSize: 12, fill: "#475569" }}
                label={{
                  value: "Time (seconds, log scale)",
                  angle: -90,
                  position: "insideLeft",
                  style: { textAnchor: "middle" },
                }}
              />
              <Tooltip
                formatter={(_value, name, item) => {
                  const rawKey = `${String(item.dataKey)}__raw`;
                  const raw = Number(item.payload?.[rawKey] ?? 0);
                  return [formatDurationShort(raw), name];
                }}
              />
              <Legend />
              {series.map((item) => (
                <Line
                  key={item.sceneId}
                  type="linear"
                  dataKey={item.sceneId}
                  name={item.sceneLabel}
                  stroke={item.color}
                  strokeWidth={2}
                  connectNulls={false}
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function TimeStatChip({
  label,
  color,
  count,
  medianSec,
  iqrSec,
}: {
  label: string;
  color: string;
  count: number;
  medianSec: number;
  iqrSec: number;
}) {
  return (
    <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-xs text-[#334155]">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
        <span className="font-semibold">{label}</span>
        <span className="text-[#64748b]">n={count}</span>
      </div>
      <p className="mt-1">
        Median {formatDurationShort(medianSec)} · IQR {formatDurationShort(iqrSec)}
      </p>
    </div>
  );
}

function LatencyStatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-[#64748b]">{label}</p>
      <p className="mt-1 text-sm font-semibold text-[#0f172a]">{value}</p>
    </div>
  );
}

function Panel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-white/70 bg-white/90 p-4 shadow-[0_6px_20px_rgba(15,23,42,0.06)] backdrop-blur-[2px]",
        className,
      )}
    >
      {children}
    </div>
  );
}

function PanelHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-3">
      <h3 className="text-base font-semibold text-[#0f172a]">{title}</h3>
      <p className="mt-1 text-xs text-[#64748b]">{subtitle}</p>
    </div>
  );
}

function PanelEmpty({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-3 py-6 text-center text-sm text-[#64748b]">
      {text}
    </div>
  );
}

function SmallMetric({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-[#e2e8f0] bg-white px-2.5 py-2">
      <div className="flex items-center gap-1.5 text-[#64748b]">
        {icon}
        <p className="text-[11px] uppercase tracking-wide">{label}</p>
      </div>
      <p className="mt-1 text-sm font-semibold text-[#0f172a]">{value}</p>
    </div>
  );
}

function TurnMetricBadge({ label, value }: { label: string; value: number | null }) {
  return (
    <span className="rounded-full border border-[#cbd5e1] bg-white px-2.5 py-1 font-semibold text-[#0f172a]">
      {label}: {typeof value === "number" ? Math.round(value) : "-"}
    </span>
  );
}

function StatusPill({ status }: { status: SceneScoreStatus }) {
  if (status === "completed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#bbf7d0] bg-[#f0fdf4] px-3 py-1 text-xs font-semibold text-[#15803d]">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Complete
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#fecaca] bg-[#fff1f2] px-3 py-1 text-xs font-semibold text-[#be123c]">
        <CircleAlert className="h-3.5 w-3.5" />
        Failed
      </span>
    );
  }
  if (status === "running") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#fde68a] bg-[#fffbeb] px-3 py-1 text-xs font-semibold text-[#b45309]">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Scoring
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-3 py-1 text-xs font-semibold text-[#64748b]">
      Pending
    </span>
  );
}

function TurnStatusBadge({
  status,
}: {
  status: DetailedInteractionTurn["status"];
}) {
  if (status === "completed") {
    return (
      <span className="inline-flex rounded-full border border-[#bbf7d0] bg-[#f0fdf4] px-2.5 py-1 text-xs font-semibold text-[#15803d]">
        Completed
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex rounded-full border border-[#fecaca] bg-[#fff1f2] px-2.5 py-1 text-xs font-semibold text-[#be123c]">
        Failed
      </span>
    );
  }
  if (status === "running") {
    return (
      <span className="inline-flex rounded-full border border-[#fde68a] bg-[#fffbeb] px-2.5 py-1 text-xs font-semibold text-[#b45309]">
        Running
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full border border-[#cbd5e1] bg-white px-2.5 py-1 text-xs font-semibold text-[#64748b]">
      Queued
    </span>
  );
}

function buildSceneEntries(
  tasks: SimulationTaskState[],
  snapshots: Record<string, SceneScoreSnapshot>,
) {
  const entries: SceneEntry[] = [];

  tasks.forEach((task) => {
    task.scenes.forEach((scene) => {
      const snapshot = snapshots[scene.id] ?? null;
      entries.push({
        id: scene.id,
        taskId: task.id,
        taskName: task.name ?? null,
        taskDescription: task.description ?? null,
        title: snapshot?.sceneTitle ?? scene.title ?? sceneFallbackLabel(scene),
        type: scene.type,
        status: snapshot?.status ?? (scene.progress?.completed ? "running" : "pending"),
        scoreValue:
          typeof snapshot?.score === "number"
            ? Math.round(Math.max(0, Math.min(100, snapshot.score)))
            : null,
        snapshot,
        sceneCreatedAt: scene.createdAt,
        sceneCompletedAt: scene.progress?.completedAt ?? null,
      });
    });
  });

  return entries;
}

function buildInteractionSceneSummaries(
  scenes: SceneEntry[],
  interactionLive: InteractionLiveMap,
): InteractionSceneSummary[] {
  return scenes
    .filter((scene) => scene.type === "INTERACTION")
    .map((scene) => {
      const breakdown = isInteractionBreakdown(scene.snapshot?.breakdown)
        ? scene.snapshot?.breakdown
        : null;
      const live = interactionLive[scene.id];
      const turns = buildDetailedTurns(live?.turns, breakdown?.audio?.turns);

      const finals = turns
        .map((turn) => turn.finalScore)
        .filter((value): value is number => typeof value === "number");
      const llms = turns
        .map((turn) => turn.llmScore)
        .filter((value): value is number => typeof value === "number");
      const audios = turns
        .map((turn) => turn.audioScore)
        .filter((value): value is number => typeof value === "number");

      const latestObjectiveMap =
        (live?.turns.at(-1)?.objectiveContext?.objectiveState as
          | Record<string, string>
          | undefined) ?? {};
      const objectiveStatuses = Object.values(latestObjectiveMap);

      return {
        scene,
        connected: live?.connected ?? false,
        turns,
        completedTurns: turns.filter((turn) => turn.status === "completed").length,
        failedTurns: turns.filter((turn) => turn.status === "failed").length,
        avgFinal: averageOrNull(finals),
        avgLlm: averageOrNull(llms),
        avgAudio: averageOrNull(audios),
        objectiveDone: objectiveStatuses.filter((status) => status === "completed").length,
        objectiveTotal: objectiveStatuses.length,
      };
    });
}

function buildDetailedTurns(
  liveTurns: InteractionTurnScoreSnapshot[] | undefined,
  fallbackTurns: InteractionAudioTurnScore[] | undefined,
): DetailedInteractionTurn[] {
  if (liveTurns?.length) {
    return liveTurns
      .slice()
      .sort((a, b) => a.sequence - b.sequence)
      .map((turn) => ({
        id: turn.id,
        sequence: turn.sequence,
        status: turn.status,
        attempts: turn.attempts ?? 0,
        finalScore: turn.finalScore,
        llmScore: turn.llmScore,
        audioScore: turn.audioScore,
        rationale: turn.rationale,
        transcript:
          (turn.objectiveContext?.currentUserSpeech as string | undefined) ?? null,
        shortDescription: summarizeTurn(turn.rationale),
        nextObjective:
          (turn.objectiveContext?.nextObjective as string | null | undefined) ?? null,
        completedObjectives: Array.isArray(turn.objectiveContext?.completedObjectives)
          ? (turn.objectiveContext?.completedObjectives as string[])
          : [],
        suggestions: Array.isArray(turn.suggestions)
          ? (turn.suggestions as string[])
          : [],
        error: turn.error,
        startedAt: turn.startedAt ?? null,
        completedAt: turn.completedAt ?? null,
        updatedAt: turn.updatedAt,
        audioAnalysis: turn.audioAnalysis,
      }));
  }

  if (!fallbackTurns?.length) {
    return [];
  }

  return fallbackTurns
    .slice()
    .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0))
    .map((turn) => ({
      id: turn.id,
      sequence: turn.sequence ?? 0,
      status:
        turn.status === "processing"
          ? "running"
          : turn.status === "pending"
          ? "queued"
          : turn.status,
      attempts: 0,
      finalScore:
        typeof turn.overallScore === "number" ? Math.round(turn.overallScore) : null,
      llmScore:
        typeof turn.turnScore?.score === "number" ? Math.round(turn.turnScore.score) : null,
      audioScore: null,
      rationale: turn.turnScore?.rationale ?? turn.summary ?? null,
      transcript: turn.transcript ?? null,
      shortDescription: summarizeTurn(turn.turnScore?.rationale ?? turn.summary ?? null),
      nextObjective: null,
      completedObjectives: [],
      suggestions: [],
      error: null,
      startedAt: turn.startedAt ?? null,
      completedAt: turn.completedAt ?? null,
      updatedAt: turn.completedAt ?? turn.startedAt ?? null,
      audioAnalysis: null,
    }));
}

function buildSceneDurationData(scenes: SceneEntry[]) {
  const points: SceneDurationPoint[] = [];
  const categoryDurations = new Map<Category, number[]>();

  scenes.forEach((scene) => {
    const start = toMillis(scene.sceneCreatedAt);
    const end = toMillis(scene.sceneCompletedAt);
    if (!start || !end || end < start) {
      return;
    }
    const seconds = Math.max(1, (end - start) / 1000);
    const category = scene.type;
    const x = categoryOrder(category) + deterministicJitter(scene.id);
    const point: SceneDurationPoint = {
      sceneId: scene.id,
      sceneTitle: scene.title,
      category,
      categoryLabel: CATEGORY_LABEL[category],
      x,
      seconds,
      logSeconds: logSeconds(seconds),
    };
    points.push(point);
    const existing = categoryDurations.get(category);
    if (existing) {
      existing.push(seconds);
    } else {
      categoryDurations.set(category, [seconds]);
    }
  });

  const stats: CategoryRobustStats[] = ([
    "CHOICE",
    "CLASSIFY",
    "INTERACTION",
    "DESCRIPTION",
  ] as Category[])
    .map((category) => {
      const values = categoryDurations.get(category) ?? [];
      if (!values.length) {
        return null;
      }
      const sorted = values.slice().sort((a, b) => a - b);
      const medianSec = quantile(sorted, 0.5);
      const q1Sec = quantile(sorted, 0.25);
      const q3Sec = quantile(sorted, 0.75);
      return {
        category,
        label: CATEGORY_LABEL[category],
        count: sorted.length,
        medianSec,
        q1Sec,
        q3Sec,
        iqrSec: Math.max(0, q3Sec - q1Sec),
      };
    })
    .filter((entry): entry is CategoryRobustStats => Boolean(entry));

  return { points, stats };
}

function buildResponseLatencyData({
  interactionSummaries,
  interactionLive,
  transcriptsByScene,
}: {
  interactionSummaries: InteractionSceneSummary[];
  interactionLive: InteractionLiveMap;
  transcriptsByScene: Record<string, ResultsInteractionTranscriptEntry[]>;
}) {
  const series: ResponseLatencySeries[] = [];
  const allSeconds: number[] = [];

  interactionSummaries.forEach((summary, index) => {
    const points = buildResponseLatencyPointsFromLiveTurns({
      sceneId: summary.scene.id,
      sceneLabel: summary.scene.title,
      turns: interactionLive[summary.scene.id]?.turns ?? [],
    });

    const fallbackPoints = points.length
      ? points
      : buildResponseLatencyPointsFromTranscript({
          sceneId: summary.scene.id,
          sceneLabel: summary.scene.title,
          transcript: transcriptsByScene[summary.scene.id] ?? [],
        });

    if (!fallbackPoints.length) {
      return;
    }

    series.push({
      sceneId: summary.scene.id,
      sceneLabel: summary.scene.title,
      color: INTERACTION_SERIES_COLORS[index % INTERACTION_SERIES_COLORS.length],
      points: fallbackPoints.sort((a, b) => a.turn - b.turn),
    });
    fallbackPoints.forEach((point) => {
      allSeconds.push(point.seconds);
    });
  });

  const sortedAll = allSeconds.slice().sort((a, b) => a - b);
  const globalStats =
    sortedAll.length > 0
      ? {
          count: sortedAll.length,
          medianSec: quantile(sortedAll, 0.5),
          p75Sec: quantile(sortedAll, 0.75),
          p95Sec: quantile(sortedAll, 0.95),
          maxSec: sortedAll[sortedAll.length - 1] ?? 0,
        }
      : {
          count: 0,
          medianSec: 0,
          p75Sec: 0,
          p95Sec: 0,
          maxSec: 0,
        };

  return { series, globalStats };
}

function buildResponseLatencyPointsFromLiveTurns({
  sceneId,
  sceneLabel,
  turns,
}: {
  sceneId: string;
  sceneLabel: string;
  turns: InteractionTurnScoreSnapshot[];
}) {
  const points: ResponseLatencyPoint[] = [];

  turns
    .slice()
    .sort((a, b) => a.sequence - b.sequence)
    .forEach((turn) => {
      const priorAgentTimestamp = extractNumericField(
        turn.objectiveContext,
        "priorAgentTimestamp",
      );
      const currentUserTimestamp = extractNumericField(
        turn.objectiveContext,
        "currentUserTimestamp",
      );
      if (priorAgentTimestamp === null || currentUserTimestamp === null) {
        return;
      }
      const seconds = Math.max(1, (currentUserTimestamp - priorAgentTimestamp) / 1000);
      points.push({
        sceneId,
        sceneLabel,
        turn: turn.sequence,
        seconds,
        logSeconds: logSeconds(seconds),
      });
    });

  return points;
}

function buildResponseLatencyPointsFromTranscript({
  sceneId,
  sceneLabel,
  transcript,
}: {
  sceneId: string;
  sceneLabel: string;
  transcript: ResultsInteractionTranscriptEntry[];
}) {
  const points: ResponseLatencyPoint[] = [];
  let priorAgentTimestamp: number | null = null;

  transcript
    .slice()
    .sort((a, b) => a.timestamp - b.timestamp)
    .forEach((entry) => {
      if (entry.speaker === "agent") {
        priorAgentTimestamp = entry.timestamp;
        return;
      }
      if (entry.speaker !== "user" || priorAgentTimestamp === null) {
        return;
      }
      const seconds = Math.max(1, (entry.timestamp - priorAgentTimestamp) / 1000);
      points.push({
        sceneId,
        sceneLabel,
        turn: entry.turnSequence,
        seconds,
        logSeconds: logSeconds(seconds),
      });
    });

  return points;
}

function collectInteractionMetrics(summaries: InteractionSceneSummary[]): NumericMetric[] {
  const aggregates = new Map<string, { label: string; sum: number; count: number }>();

  const pushMetric = (key: string, label: string, value: number) => {
    const normalized = normalizeMetricValue(value);
    if (normalized === null) {
      return;
    }
    const existing = aggregates.get(key);
    if (existing) {
      existing.sum += normalized;
      existing.count += 1;
      return;
    }
    aggregates.set(key, { label, sum: normalized, count: 1 });
  };

  for (const summary of summaries) {
    for (const turn of summary.turns) {
      if (typeof turn.llmScore === "number") {
        pushMetric("turn.llm", "Turn LLM", turn.llmScore);
      }
      if (typeof turn.audioScore === "number") {
        pushMetric("turn.audio", "Turn Audio", turn.audioScore);
      }
      if (typeof turn.finalScore === "number") {
        pushMetric("turn.final", "Turn Final", turn.finalScore);
      }

      const flattened = flattenNumericObject(turn.audioAnalysis);
      for (const metric of flattened) {
        pushMetric(metric.key, metric.label, metric.value);
      }
    }

    const breakdown = isInteractionBreakdown(summary.scene.snapshot?.breakdown)
      ? summary.scene.snapshot?.breakdown
      : null;
    const scorecard = Array.isArray(breakdown?.scorecard) ? breakdown.scorecard : [];
    for (const dimension of scorecard) {
      if (typeof dimension?.score !== "number") {
        continue;
      }
      const key = `scorecard.${dimension.key ?? dimension.label ?? "metric"}`;
      const label = dimension.label ?? dimension.key ?? "Scorecard metric";
      pushMetric(key, label, dimension.score);
    }
  }

  return Array.from(aggregates.entries())
    .map(([key, metric]) => ({
      key,
      label: metric.label,
      score: Math.round(metric.sum / Math.max(metric.count, 1)),
      count: metric.count,
    }))
    .sort((a, b) => b.count - a.count || b.score - a.score)
    .slice(0, 14);
}

function logSeconds(seconds: number) {
  return Math.log1p(Math.max(0, seconds));
}

function expSeconds(logValue: number) {
  return Math.expm1(Math.max(0, logValue));
}

function quantile(sortedValues: number[], q: number) {
  if (!sortedValues.length) {
    return 0;
  }
  if (sortedValues.length === 1) {
    return sortedValues[0] ?? 0;
  }
  const position = (sortedValues.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const lowerValue = sortedValues[lower] ?? 0;
  const upperValue = sortedValues[upper] ?? lowerValue;
  if (lower === upper) {
    return lowerValue;
  }
  const fraction = position - lower;
  return lowerValue + (upperValue - lowerValue) * fraction;
}

function extractNumericField(
  source: Record<string, unknown> | null,
  key: string,
) {
  if (!source) {
    return null;
  }
  const value = source[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

function buildLogTicks(maxLogValue: number) {
  const candidates = [1, 5, 10, 30, 60, 180, 300, 900, 1800, 3600, 10800, 21600, 43200, 86400, 172800];
  const ticks = [0];
  candidates.forEach((seconds) => {
    const tick = logSeconds(seconds);
    if (tick <= maxLogValue + 0.001) {
      ticks.push(tick);
    }
  });
  return ticks;
}

function formatDurationShort(seconds: number) {
  if (!Number.isFinite(seconds) || Number.isNaN(seconds)) {
    return "-";
  }
  if (seconds < 60) {
    return `${Math.round(seconds)}s`;
  }
  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.round(seconds % 60);
    return remainder > 0 ? `${minutes}m ${remainder}s` : `${minutes}m`;
  }
  if (seconds < 86400) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
}

function deterministicJitter(seed: string) {
  const hash = hashString(seed);
  return ((hash % 1000) / 1000 - 0.5) * 0.36;
}

function hashString(value: string) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function categoryOrder(category: Category) {
  if (category === "CHOICE") return 0;
  if (category === "CLASSIFY") return 1;
  if (category === "INTERACTION") return 2;
  return 3;
}

function fromCategoryOrder(order: number): Category | null {
  if (order === 0) return "CHOICE";
  if (order === 1) return "CLASSIFY";
  if (order === 2) return "INTERACTION";
  if (order === 3) return "DESCRIPTION";
  return null;
}

function flattenNumericObject(
  value: Record<string, unknown> | null,
  parent = "audio",
): Array<{ key: string; label: string; value: number }> {
  if (!value) {
    return [];
  }

  const output: Array<{ key: string; label: string; value: number }> = [];

  const walk = (node: unknown, path: string[]) => {
    if (typeof node === "number") {
      output.push({
        key: path.join("."),
        label: path[path.length - 1]?.replace(/_/g, " ") ?? "metric",
        value: node,
      });
      return;
    }

    if (!node || typeof node !== "object" || Array.isArray(node)) {
      return;
    }

    for (const [childKey, childValue] of Object.entries(node)) {
      walk(childValue, [...path, childKey]);
    }
  };

  walk(value, [parent]);
  return output;
}

function normalizeMetricValue(value: number) {
  if (!Number.isFinite(value) || Number.isNaN(value)) {
    return null;
  }
  const normalized = value <= 1 && value >= 0 ? value * 100 : value;
  return Math.max(0, Math.min(100, normalized));
}

function summarizeTurn(text: string | null | undefined) {
  if (!text?.trim()) {
    return "No turn summary available yet.";
  }
  const cleaned = text.trim();
  if (cleaned.length <= 140) {
    return cleaned;
  }
  return `${cleaned.slice(0, 137)}...`;
}

function averageOrNull(values: number[]) {
  if (!values.length) {
    return null;
  }
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function toMillis(value: string | null | undefined) {
  if (!value) {
    return 0;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function readableStatus(status: SceneScoreStatus) {
  if (status === "completed") return "Completed";
  if (status === "running") return "Scoring";
  if (status === "failed") return "Failed";
  return "Pending";
}

function isInteractionBreakdown(
  value: SceneScoreSnapshot["breakdown"] | undefined | null,
): value is InteractionScoreBreakdown {
  return Boolean(
    value &&
      typeof value === "object" &&
      (value as { type?: string }).type === "interaction",
  );
}

function upsertTurn(
  turns: InteractionTurnScoreSnapshot[],
  nextTurn: InteractionTurnScoreSnapshot,
) {
  const next = turns.slice();
  const index = next.findIndex((turn) => turn.turnId === nextTurn.turnId);
  if (index >= 0) {
    next[index] = nextTurn;
  } else {
    next.push(nextTurn);
  }
  return next.sort((a, b) => a.sequence - b.sequence);
}
