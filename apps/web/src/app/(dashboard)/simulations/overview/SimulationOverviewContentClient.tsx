"use client";

import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button, Text } from "@instructure/ui";

import { ModuleEmptyStateCard } from "@/components/dashboard/ModuleEmptyStateCard";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";
import { StartTutorialButton } from "@/components/interview/StartTutorialButton";

import { RoundScoreMeter } from "@/components/dashboard/RoundScoreMeter";
import { ScoreTrendline } from "@/components/dashboard/ScoreTrendline";
import { SceneTypeScoreTrends } from "@/components/simulation/analytics/SceneTypeScoreTrends";
import { SessionTypePerformanceChart } from "@/components/simulation/analytics/SessionTypePerformanceChart";
import { InteractionMetricRadar } from "@/components/simulation/analytics/InteractionMetricRadar";
import type {
  calculateStats,
  buildScoreHistory,
  buildSceneTypeTrend,
  summarizeSceneTypeScores,
  summarizeInteractionInsights,
  buildSessionTypePerformance,
  buildInteractionMetricAverages,
  SimulationOverviewSession,
  InteractionInsightPoint,
} from "@/lib/simulations/overview-insights";

type SimulationOverviewContentProps = {
  stats: ReturnType<typeof calculateStats>;
  scoreHistory: ReturnType<typeof buildScoreHistory>;
  sceneTypeTrend: ReturnType<typeof buildSceneTypeTrend>;
  sceneTypeSummary: ReturnType<typeof summarizeSceneTypeScores>;
  interactionInsights: ReturnType<typeof summarizeInteractionInsights>;
  sessionTypePerformance: ReturnType<typeof buildSessionTypePerformance>;
  interactionMetricAverages: ReturnType<typeof buildInteractionMetricAverages>;
  recent: Array<SimulationOverviewSession & { resultsAvailable: boolean }>;
  hasCompletedRuns: boolean;
};

export function SimulationOverviewContentClient({
  stats,
  scoreHistory,
  sceneTypeTrend,
  sceneTypeSummary,
  interactionInsights,
  sessionTypePerformance,
  interactionMetricAverages,
  recent,
  hasCompletedRuns,
}: SimulationOverviewContentProps) {
  const router = useRouter();
  const highestScore = scoreHistory.length
    ? Math.max(...scoreHistory.map((entry) => entry.score))
    : 0;
  const lowestScore = scoreHistory.length
    ? Math.min(...scoreHistory.map((entry) => entry.score))
    : 0;

  return (
    <div className="space-y-6" data-tour="simulation-overview">
      <div className="rounded-2xl border border-white/60 bg-white/80 p-4 shadow-sm md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Text as="p" weight="bold" size="small">Simulation Overview</Text>
            <Text as="p" size="small" color="secondary">
              Analyze readiness trends across generated work simulation runs.
            </Text>
          </div>
          <div className="flex items-center gap-2">
            <StartTutorialButton moduleId="simulation" />
            <Button color="primary" size="small" onClick={() => router.push("/simulations/new")}>
              Start New Simulation Run
            </Button>
          </div>
        </div>
      </div>
      {!hasCompletedRuns ? (
        <ModuleEmptyStateCard module="simulation" />
      ) : (
        <>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,420px)_1fr]">
        <RoundScoreMeter
          module="simulation"
          value={Number.isFinite(stats.averageScore) ? stats.averageScore : 0}
          title="Overall Simulation Score"
          subtitle="Average from scored simulation runs"
          minLabel="Low"
          maxLabel="High"
          ctaHref="/simulations/new"
          ctaLabel="New Simulation Run"
        />

        <div className="rounded-2xl border border-white/60 bg-white/80 p-4 shadow-sm md:p-6">
          <p className="text-sm font-semibold text-slate-900">Score summary</p>
          <p className="text-sm text-slate-600">
            Core run metrics from scored simulation sessions.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
            <StatPill label="Total Runs" value={stats.totalRuns.toString()} />
            <StatPill label="Highest Score" value={`${highestScore}/100`} />
            <StatPill label="Lowest Score" value={`${lowestScore}/100`} />
            <StatPill
              label="Average Score"
              value={`${Number.isFinite(stats.averageScore) ? Math.round(stats.averageScore) : 0}/100`}
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-white/60 bg-white/80 p-4 shadow-sm md:p-6">
        <p className="text-lg font-semibold text-slate-900">Main score trendline</p>
        <p className="text-sm text-slate-600">
          Scored simulation runs plotted over time.
        </p>
        <div className="mt-4 rounded-2xl border border-slate-200 bg-white/70 p-3">
          {scoreHistory.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">
              Complete a run to unlock score trends.
            </p>
          ) : (
            <ScoreTrendline
              data={scoreHistory.map((entry) => ({
                id: entry.id,
                date: entry.date,
                score: entry.score,
                label: entry.label,
              }))}
            />
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-white/60 bg-white/80 p-4 shadow-sm md:p-6">
        <div className="flex flex-col gap-2 border-b border-dashed border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Scene breakdown</h2>
            <p className="text-sm text-slate-600">
              MCQ, Classify, and Call scene score trends.
            </p>
          </div>
        </div>
        {sceneTypeTrend.length === 0 ? (
          <p className="py-6 text-sm text-slate-500">
            Play through scenes to generate per-type scoring insights.
          </p>
        ) : (
          <div className="space-y-6 pt-6">
            <div className="grid gap-4 md:grid-cols-3">
              {sceneTypeSummary.map((item) => (
                <div
                  key={item.key}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500">
                    {item.label}
                  </p>
                  <p className="mt-3 text-3xl font-semibold text-slate-900">
                    {item.average !== null ? `${item.average}/100` : "—"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                </div>
              ))}
            </div>
            <SceneTypeScoreTrends data={sceneTypeTrend} />
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/60 bg-white/80 p-4 shadow-sm md:p-6">
          <div className="flex flex-col gap-2 border-b border-dashed border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Per-run scene scores</h2>
              <p className="text-sm text-slate-600">
                MCQ, Classify, and Interaction averages per completed run.
              </p>
            </div>
          </div>
          {sessionTypePerformance.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">
              Finish a scored run to unlock per-scene score comparisons.
            </p>
          ) : (
            <div className="pt-6">
              <SessionTypePerformanceChart data={sessionTypePerformance} />
            </div>
          )}
        </section>
        <section className="rounded-2xl border border-white/60 bg-white/80 p-4 shadow-sm md:p-6">
          <div className="flex flex-col gap-2 border-b border-dashed border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Interaction rubrics</h2>
              <p className="text-sm text-slate-600">
                Aggregated rubric and audio metrics from analyzed interaction scenes.
              </p>
            </div>
          </div>
          {interactionMetricAverages.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">
              Play an interaction scene to collect rubric signals for this chart.
            </p>
          ) : (
            <div className="pt-6">
              <InteractionMetricRadar data={interactionMetricAverages} />
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-white/60 bg-white/80 p-4 shadow-sm md:p-6">
        <div className="flex flex-col gap-2 border-b border-dashed border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Call scoring deep dive</h2>
            <p className="text-sm text-slate-600">
              Interaction-scene score snapshots to monitor speaking consistency.
            </p>
          </div>
        </div>
        {interactionInsights.totalScored === 0 ? (
          <p className="py-6 text-sm text-slate-500">
            Play an interaction scene to unlock detailed call analytics.
          </p>
        ) : (
          <div className="space-y-6 pt-6">
            <div className="grid gap-4 md:grid-cols-3">
              <CallInsightCard
                label="Avg. call score"
                value={
                  interactionInsights.average !== null
                    ? `${interactionInsights.average}/100`
                    : "—"
                }
                helper="Across completed interaction scenes"
              />
              <CallInsightCard
                label="Best recent call"
                value={
                  interactionInsights.best
                    ? `${interactionInsights.best.normalizedScore}/100`
                    : "—"
                }
                helper={interactionInsights.best?.label ?? "Most recent high score"}
              />
              <CallInsightCard
                label="Scored calls"
                value={interactionInsights.totalScored.toString()}
                helper="Lifetime completed interactions"
              />
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500">
                Recent calls
              </p>
              <RecentCallChart data={interactionInsights.recent} />
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-white/60 bg-white/80 p-4 shadow-sm md:p-6">
        <div className="flex flex-col gap-2 border-b border-dashed border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Recent sessions</h2>
            <p className="text-sm text-slate-600">
              Latest simulation drafts and their scoring status.
            </p>
          </div>
          <Button color="secondary" size="small" href="/simulations/history" as="a">
            View full history
          </Button>
        </div>
        {recent.length === 0 ? (
          <p className="py-6 text-sm text-slate-500">
            No runs yet. Create a new simulation to see it appear here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {recent.map((simulation) => {
              const sceneCount = simulation.tasks.reduce(
                (sum, task) => sum + task._count.scenes,
                0,
              );
              const ready =
                sceneCount > 0 && simulation.generationJob?.status !== "running";
              return (
                <div
                  key={simulation.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {simulation.role ?? "Untitled run"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {sceneCount} scene{sceneCount === 1 ? "" : "s"} drafted ·{" "}
                      {ready
                        ? "Ready"
                        : simulation.generationJob?.status === "running"
                          ? "Generating"
                          : "Drafting"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
                    <span>
                      Score:{" "}
                      {simulation.overallScore !== null
                        ? `${Math.round(simulation.overallScore)} / 100`
                        : "Pending"}
                    </span>
                    <Button
                      size="small"
                      withBackground={false}
                      href={`/simulations/${simulation.id}`}
                      as="a"
                      renderIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    >
                      Open simulation
                    </Button>
                    {simulation.resultsAvailable ? (
                      <Button
                        color="primary"
                        size="small"
                        href={`/simulations/${simulation.id}/results`}
                        as="a"
                        renderIcon={<ArrowRight className="h-3.5 w-3.5" />}
                      >
                        Open results
                      </Button>
                    ) : (
                      <Button size="small" color="secondary" interaction="disabled">
                        Results pending
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
        </>
      )}
      <ModuleTourWrapper moduleId="simulation" enabled={true} />
    </div>
  );
}

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function CallInsightCard({
  label,
  value,
  helper,
}: {
  label: string;
  value: string;
  helper: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500">
        {label}
      </p>
      <p className="mt-3 text-2xl font-semibold text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{helper}</p>
    </div>
  );
}

function RecentCallChart({ data }: { data: InteractionInsightPoint[] }) {
  if (!data.length) return null;
  const formatter = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

  return (
    <div className="pt-4">
      <div className="flex h-36 items-end gap-3">
        {data.map((point) => {
          const height = Math.max(6, point.normalizedScore);
          return (
            <div key={point.id} className="flex flex-1 flex-col items-center">
              <div
                className="w-full rounded-t-2xl bg-emerald-500"
                style={{ height: `${height}%` }}
                aria-label={`${point.label} scored ${point.normalizedScore}`}
              />
              <span className="mt-2 text-xs text-slate-500">
                {formatter.format(point.createdAt)}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Bars track the last six interaction scores. Taller bars represent higher
        normalized percentages.
      </p>
    </div>
  );
}
