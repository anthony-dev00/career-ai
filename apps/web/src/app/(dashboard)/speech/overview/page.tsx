import { redirect } from "next/navigation";

import {
  getAuthenticatedUser,
  getPerformanceAreas,
  getSpeechCadence,
  getSpeechHistory,
  getSpeechStats,
} from "@/lib/server/speech-data";
import { getMembershipForUser } from "@/lib/server/organizations";
import { buildSpeechOverviewInsights } from "@/lib/speech/history-insights";
import {
  ActiveRunCallout,
  CadenceCalendar,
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
import { prisma } from "@/lib/prisma";

function formatRelativeDate(input: string | Date | null | undefined): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "—";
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

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m > 0 ? `${m}m ${s.toString().padStart(2, "0")}s` : `${s}s`;
}

export default async function SpeechOverviewPage() {
  let user: Awaited<ReturnType<typeof getAuthenticatedUser>>;
  try {
    user = await getAuthenticatedUser();
  } catch {
    redirect("/auth/signin");
  }

  const membership = await getMembershipForUser(user.id);
  const orgId = membership.organizationId;

  const [historyData, stats, performanceAreas, cadenceSeries, processingSession] =
    await Promise.all([
      getSpeechHistory(user.id, orgId, { limit: 80, sortBy: "date" }),
      getSpeechStats(user.id, orgId),
      getPerformanceAreas(user.id, orgId),
      getSpeechCadence(user.id, orgId, { days: 84, includeUnscored: true }),
      prisma.speechCoachSession.findFirst({
        where: { userId: user.id, speechCoachAnalysis: null },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      }),
    ]);
  const history = historyData.entries;

  if (stats.totalSessions === 0) {
    return (
      <OverviewEmptyState
        title="No speech runs yet"
        description="Record your first short take to unlock clarity, pacing, and confidence coaching."
        action={<PrimaryAction href="/speech/coach">Record your first take</PrimaryAction>}
      />
    );
  }

  const insights = buildSpeechOverviewInsights({
    history,
    stats,
    performanceAreas,
    cadenceSeries,
  });

  const h = insights.headline;
  const { verdict, helper } = deriveVerdict({
    score: h.averageScore,
    delta: h.scoreDelta,
    runs: h.totalRuns,
    module: "speech",
  });

  const sideKpis: Kpi[] = [
    {
      label: "Latest run",
      value: h.latestScore,
      suffix: "/100",
      delta:
        h.scoreDelta === 0
          ? { direction: "flat", label: "no change" }
          : {
              direction: h.scoreDelta > 0 ? "up" : "down",
              label: `${h.scoreDelta > 0 ? "+" : ""}${h.scoreDelta} vs avg`,
            },
    },
    { label: "Personal best", value: h.bestScore, suffix: "/100" },
    {
      label: "Streak",
      value: h.streakDays,
      suffix: h.streakDays === 1 ? "day" : "days",
      hint: h.sessionsLast7Days > 0 ? `${h.sessionsLast7Days} this week` : undefined,
    },
    {
      label: "Practice",
      value: Math.round(h.totalPracticeMinutes),
      suffix: "min",
      hint: "all time",
    },
  ];

  const trend: TrendPoint[] = insights.trend.scoreSeries.map((p, idx) => ({
    date: p.date,
    score: p.score,
    label: p.label || `#${idx + 1}`,
  }));

  const dimensions: DimensionRow[] = insights.dimensions.scores.map((d) => ({
    label: d.section,
    score: d.score,
    status: statusFromScore(d.score),
  }));

  const cadenceDays = insights.trend.cadenceSeries.map((c) => ({
    date: c.date,
    count: c.sessions,
  }));

  const wins: CoachItem[] = insights.coaching.wins
    .slice(0, 3)
    .map((w) => ({ text: w }));
  const focus: CoachItem[] = insights.coaching.focus
    .slice(0, 3)
    .map((f) => ({ text: f }));

  // Top recommendations from the coaching queue
  const recs: Recommendation[] = insights.coaching.queue.slice(0, 3).map((q) => ({
    id: q.id,
    title: q.title,
    detail: q.drill ?? q.fix,
    priority: q.severity,
    effort: q.severity === "high" ? "moderate" : "quick",
    href: `/speech/${q.sessionId}/results`,
  }));
  if (recs.length < 3 && h.sessionsLast7Days < 3) {
    recs.push({
      id: "cadence",
      title: "Lock in 3 short takes this week",
      detail: "Daily 90-second reps move scores faster than long, infrequent sessions.",
      priority: "medium",
      effort: "quick",
      href: "/speech/coach",
    });
  }

  const recentList: RecentSession[] = insights.recentSessions
    .slice(0, 5)
    .map((s) => ({
      id: s.sessionId,
      title: `Speech run · ${s.sessionId.slice(0, 6).toUpperCase()}`,
      subtitle: formatDuration(s.duration),
      date: formatRelativeDate(s.createdAt),
      score: s.score,
      status: s.status === "Completed" ? undefined : s.status,
      href: `/speech/${s.sessionId}/results`,
    }));

  // Signal: top issue groups (where problems cluster)
  const issueRows = insights.diagnostics.issueDistribution
    .slice(0, 5)
    .map((iss) => ({
      label: iss.type,
      value: `${iss.count} flag${iss.count === 1 ? "" : "s"}`,
      hint: `${iss.percentage}% of issues`,
      tone: iss.percentage >= 30 ? ("warn" as const) : ("neutral" as const),
    }));

  return (
    <OverviewShell>
      {/* Zone 1 — STATE */}
      <Hero
        score={h.averageScore}
        verdict={verdict}
        helper={helper}
        delta={
          h.scoreDelta === 0
            ? { direction: "flat", label: "0" }
            : {
                direction: h.scoreDelta > 0 ? "up" : "down",
                label: `${h.scoreDelta > 0 ? "+" : ""}${h.scoreDelta}`,
              }
        }
        sideKpis={sideKpis}
      />

      {processingSession ? (
        <ActiveRunCallout
          title="Your latest take is still processing"
          description="Analysis will show up here as soon as it's ready."
          href={`/speech/${processingSession.id}`}
          cta="View progress"
          tone="info"
        />
      ) : null}

      {/* Zone 2 — DIAGNOSIS */}
      <ZoneHeader title="Diagnosis" subtitle="What's working, what isn't" />

      <TrendCard
        title="Score over time"
        description="Each scored speech run, oldest to newest."
        data={trend}
        unit="score"
      />

      <DimensionsCard
        title="Delivery health"
        description="Pace, clarity, confidence, consistency, professionalism — averaged across recent runs."
        rows={dimensions}
      />

      <CadenceCalendar
        days={cadenceDays}
        description="Each square is a day in the last 12 weeks. Darker = more practice."
      />

      {issueRows.length > 0 ? (
        <SignalList
          title="Where issues cluster"
          description="The types of issues the coach calls out most often."
          rows={issueRows}
        />
      ) : null}

      <CoachPanel wins={wins} focus={focus} />

      {/* Zone 3 — ACTION */}
      <ZoneHeader title="Next" subtitle="What to do this week" />

      <RecommendationsCard
        description="Prioritised by severity. Tackle in order."
        items={recs}
      />

      <RecentSessionsCard
        title="Recent runs"
        description="Open any run to see the full analysis, transcript, and drills."
        sessions={recentList}
      />

      <Section
        title="Keep going"
        action={
          <div className="flex gap-2">
            <SecondaryAction href="/speech/history">View history</SecondaryAction>
            <PrimaryAction href="/speech/coach">Record new take</PrimaryAction>
          </div>
        }
      >
        <p className="text-[13px] leading-relaxed text-[#6B7780]">
          Short, focused takes (90–120 seconds) on one focus area shift scores
          faster than long, mixed sessions.
        </p>
      </Section>
    </OverviewShell>
  );
}
