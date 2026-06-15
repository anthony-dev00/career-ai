import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { getMembershipForUser } from "@/lib/server/organizations";
import { isSimulationResultsAvailable } from "@/lib/simulations/results-availability";
import {
  buildScoreHistory,
  calculateStats,
  summarizeInteractionInsights,
  summarizeSceneTypeScores,
  type SimulationOverviewSession,
} from "@/lib/simulations/overview-insights";
import {
  ActiveRunCallout,
  CoachPanel,
  DimensionsCard,
  type DimensionRow,
  Hero,
  type Kpi,
  OverviewEmptyState,
  OverviewShell,
  PrimaryAction,
  RecommendationsCard,
  type Recommendation,
  RecentSessionsCard,
  SecondaryAction,
  Section,
  SignalList,
  TrendCard,
  ZoneHeader,
  type CoachItem,
  type RecentSession,
  type TrendPoint,
} from "@/components/overview/OverviewShell";
import { deriveVerdict } from "@/components/overview/deriveVerdict";

export const dynamic = "force-dynamic";

function formatRelativeDate(date: Date | null | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return "—";
  const now = new Date();
  const day = 86_400_000;
  if (date.toDateString() === now.toDateString()) {
    return `Today, ${date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
  }
  if (now.getTime() - date.getTime() < day * 2) return "Yesterday";
  if (now.getTime() - date.getTime() < day * 7) {
    return date.toLocaleDateString(undefined, { weekday: "long" });
  }
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: now.getFullYear() === date.getFullYear() ? undefined : "numeric",
  });
}

function statusFromScore(score: number): DimensionRow["status"] {
  if (score >= 70) return "strong";
  if (score >= 45) return "watch";
  return "focus";
}

const SCENE_FOCUS_ADVICE: Record<string, { focus: string; win: string }> = {
  mcq: {
    focus: "Slow down on multiple-choice — re-read the prompt and rule out two options first.",
    win: "Your multiple-choice accuracy is solid.",
  },
  classify: {
    focus: "On classification scenes, restate the criteria before you sort.",
    win: "You're classifying cleanly under pressure.",
  },
  call: {
    focus: "On call scenes, lead with the goal, then move into details.",
    win: "Your calls land the goal and stay on point.",
  },
};

export default async function SimulationsOverviewPage() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }
  const userId = session.user.id;
  const membership = await getMembershipForUser(userId);

  const simulations = await prisma.simulationSession.findMany({
    where: { userId, organizationId: membership.organizationId },
    orderBy: { createdAt: "desc" },
    include: {
      generationJob: { select: { status: true } },
      tasks: {
        select: {
          id: true,
          _count: { select: { scenes: true } },
          scenes: {
            select: {
              id: true,
              type: true,
              createdAt: true,
              scores: {
                where: { userId, status: "completed" },
                orderBy: { createdAt: "desc" },
                take: 1,
                select: {
                  status: true,
                  score: true,
                  maxScore: true,
                  createdAt: true,
                  breakdown: true,
                },
              },
              progress: {
                where: { userId },
                select: { completed: true },
                take: 1,
              },
            },
          },
        },
      },
    },
  });

  const resultAvailability = new Map(
    simulations.map((sim) => [
      sim.id,
      isSimulationResultsAvailable(
        sim.tasks.map((task) => ({
          scenes: task.scenes.map((scene) => ({
            type: scene.type,
            completed: scene.progress[0]?.completed ?? false,
            scoreStatus: scene.scores[0]?.status ?? null,
          })),
        })),
      ),
    ]),
  );

  const normalized: SimulationOverviewSession[] = simulations.map((sim) => ({
    ...sim,
    tasks: sim.tasks.map((task) => ({
      ...task,
      scenes: task.scenes.map((scene) => ({
        ...scene,
        scores: scene.scores.map((score) => ({
          ...score,
          breakdown:
            typeof score.breakdown === "object" && score.breakdown !== null
              ? (score.breakdown as Record<string, unknown>)
              : null,
        })),
      })),
    })),
  }));

  const stats = calculateStats(normalized);
  const scoreHistory = buildScoreHistory(normalized);
  const sceneTypeSummary = summarizeSceneTypeScores(normalized);
  const interaction = summarizeInteractionInsights(normalized);

  const hasRuns =
    scoreHistory.length > 0 ||
    interaction.totalScored > 0 ||
    Array.from(resultAvailability.values()).some(Boolean);

  if (!hasRuns) {
    return (
      <OverviewEmptyState
        title="No completed simulation runs yet"
        description="Generate your first work simulation to unlock readiness trends, scene-type performance, and per-run analytics."
        action={<PrimaryAction href="/simulations/new">Start your first simulation</PrimaryAction>}
      />
    );
  }

  const avg = Number.isFinite(stats.averageScore) ? stats.averageScore : null;
  const best = scoreHistory.length
    ? Math.max(...scoreHistory.map((e) => e.score))
    : null;
  const latest = scoreHistory.length
    ? scoreHistory[scoreHistory.length - 1].score
    : null;
  const prevAvg =
    scoreHistory.length > 1
      ? scoreHistory.slice(0, -1).reduce((s, e) => s + e.score, 0) /
        (scoreHistory.length - 1)
      : null;
  const delta =
    latest !== null && prevAvg !== null ? Math.round(latest - prevAvg) : null;

  const { verdict, helper } = deriveVerdict({
    score: avg,
    delta,
    runs: scoreHistory.length,
    module: "simulations",
  });

  const generatingSim = normalized.find(
    (sim) => sim.generationJob?.status === "running" || sim.generationJob?.status === "queued",
  );

  const sideKpis: Kpi[] = [
    {
      label: "Latest run",
      value: latest ?? "—",
      suffix: latest === null ? undefined : "/100",
      delta:
        delta === null
          ? undefined
          : {
              direction: delta > 0 ? "up" : delta < 0 ? "down" : "flat",
              label: `${delta > 0 ? "+" : ""}${delta} vs avg`,
            },
    },
    { label: "Personal best", value: best ?? "—", suffix: best === null ? undefined : "/100" },
    {
      label: "Total runs",
      value: stats.totalRuns,
      hint:
        stats.runningRuns > 0
          ? `${stats.runningRuns} generating`
          : `${stats.readyRuns} ready`,
    },
  ];

  const trend: TrendPoint[] = scoreHistory.map((entry, idx) => ({
    date: entry.date,
    score: entry.score,
    label: `#${idx + 1}`,
  }));

  const dimensions: DimensionRow[] = sceneTypeSummary
    .filter((d) => d.average !== null)
    .map((d) => ({
      label: d.label,
      score: d.average ?? 0,
      status: d.average === null ? "focus" : statusFromScore(d.average),
    }));

  // Coach panel from scene-type strengths/weaknesses
  const sceneWinFocus = sceneTypeSummary
    .filter((d) => d.average !== null)
    .sort((a, b) => (b.average ?? 0) - (a.average ?? 0));
  const wins: CoachItem[] = sceneWinFocus
    .slice(0, 2)
    .filter((d) => (d.average ?? 0) >= 65)
    .map((d) => ({
      text:
        SCENE_FOCUS_ADVICE[d.key]?.win ?? `${d.label} performance is strong.`,
      meta: `${d.label} ${d.average}`,
    }));
  const focus: CoachItem[] = [...sceneWinFocus]
    .reverse()
    .slice(0, 2)
    .filter((d) => (d.average ?? 0) < 70)
    .map((d) => ({
      text:
        SCENE_FOCUS_ADVICE[d.key]?.focus ??
        `${d.label} is below target — practise this scene type more often.`,
      meta: `${d.label} ${d.average}`,
    }));

  // Recommendations
  const recs: Recommendation[] = [];
  const weakest = sceneWinFocus[sceneWinFocus.length - 1];
  if (weakest && (weakest.average ?? 100) < 70) {
    recs.push({
      id: "weakest-scene",
      title: `Practise more ${weakest.label.toLowerCase()} scenes`,
      detail: SCENE_FOCUS_ADVICE[weakest.key]?.focus ?? `Lift your ${weakest.label} score by running targeted reps.`,
      priority: (weakest.average ?? 0) < 50 ? "high" : "medium",
      effort: "moderate",
      href: "/simulations/new",
    });
  }
  if (interaction.best) {
    recs.push({
      id: "best-interaction",
      title: `Revisit your best interaction run`,
      detail: `Your best call scored ${interaction.best.normalizedScore}. Re-listen to see what landed and repeat the pattern.`,
      priority: "low",
      effort: "quick",
      href: `/simulations/${normalized.find((s) =>
        s.tasks.some((t) => t.scenes.some((sc) => sc.id === interaction.best?.id)),
      )?.id ?? ""}/results`,
    });
  }
  if (stats.totalRuns < 3) {
    recs.push({
      id: "volume",
      title: "Generate two more simulations this week",
      detail: "Trends and scene-type comparisons get reliable after 3+ runs.",
      priority: "medium",
      effort: "quick",
      href: "/simulations/new",
    });
  }

  // Recent runs
  const recentList: RecentSession[] = normalized.slice(0, 5).map((sim) => {
    const totalScenes = sim.tasks.reduce((sum, t) => sum + t._count.scenes, 0);
    return {
      id: sim.id,
      title: sim.role ?? "Untitled simulation",
      subtitle: [sim.cluster, totalScenes > 0 ? `${totalScenes} scene${totalScenes === 1 ? "" : "s"}` : null]
        .filter(Boolean)
        .join(" · "),
      date: formatRelativeDate(sim.createdAt),
      score: typeof sim.overallScore === "number" ? Math.round(sim.overallScore) : null,
      status: resultAvailability.get(sim.id)
        ? undefined
        : sim.generationJob?.status === "running"
          ? "Generating"
          : sim.generationJob?.status === "queued"
            ? "Queued"
            : undefined,
      href: resultAvailability.get(sim.id)
        ? `/simulations/${sim.id}/results`
        : `/simulations/${sim.id}`,
    };
  });

  // Signal: interaction scene summary
  const signalRows = interaction.totalScored > 0
    ? [
        {
          label: "Interaction scenes scored",
          value: interaction.totalScored,
          hint: "calls + open-ended",
        },
        ...(interaction.average !== null
          ? [
              {
                label: "Average call score",
                value: `${interaction.average}/100`,
                tone:
                  interaction.average >= 70
                    ? ("good" as const)
                    : interaction.average < 50
                      ? ("warn" as const)
                      : ("neutral" as const),
              },
            ]
          : []),
        ...(interaction.best
          ? [
              {
                label: "Best interaction",
                value: `${interaction.best.normalizedScore}/100`,
                hint: interaction.best.label,
                tone: "good" as const,
              },
            ]
          : []),
      ]
    : [];

  return (
    <OverviewShell>
      {/* Zone 1 — STATE */}
      <Hero
        score={avg}
        verdict={verdict}
        helper={helper}
        delta={
          delta === null
            ? undefined
            : {
                direction: delta > 0 ? "up" : delta < 0 ? "down" : "flat",
                label: `${delta > 0 ? "+" : ""}${delta}`,
              }
        }
        sideKpis={sideKpis}
      />

      {generatingSim ? (
        <ActiveRunCallout
          title="A simulation is still being built"
          description={`"${generatingSim.role ?? "Untitled simulation"}" is generating scenes. Open it to watch progress.`}
          href={`/simulations/${generatingSim.id}`}
          cta="Open"
          tone="info"
        />
      ) : null}

      {/* Zone 2 — DIAGNOSIS */}
      <ZoneHeader title="Diagnosis" subtitle="Where you shine, where to push" />

      <TrendCard
        title="Readiness over time"
        description="Overall score per scored simulation run."
        data={trend}
        unit="readiness"
      />

      <DimensionsCard
        title="Scene-type performance"
        description="Multiple-choice, classification, and interaction scores — averaged across all runs."
        rows={dimensions}
      />

      {signalRows.length > 0 ? (
        <SignalList
          title="Interaction scenes"
          description="Live conversations are the most predictive of real-world readiness."
          rows={signalRows}
        />
      ) : null}

      <CoachPanel wins={wins} focus={focus} />

      {/* Zone 3 — ACTION */}
      <ZoneHeader title="Next" subtitle="Targeted reps for this week" />

      <RecommendationsCard
        description="Prioritised by impact. Tackle in order."
        items={recs}
      />

      <RecentSessionsCard
        title="Recent runs"
        description="Open any run to see scene-by-scene scores, transcripts, and rubric breakdowns."
        sessions={recentList}
      />

      <Section
        title="Keep going"
        action={
          <div className="flex gap-2">
            <SecondaryAction href="/simulations/history">View history</SecondaryAction>
            <PrimaryAction href="/simulations/new">Generate new simulation</PrimaryAction>
          </div>
        }
      >
        <p className="text-[13px] leading-relaxed text-[#6B7780]">
          Targeted reps on your weakest scene type lift readiness fastest.
        </p>
      </Section>
    </OverviewShell>
  );
}
