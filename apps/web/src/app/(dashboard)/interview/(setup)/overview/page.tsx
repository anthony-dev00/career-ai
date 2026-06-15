import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import {
  SCORE_LABELS,
  computeOverallAverage,
  computeScoreAverages,
  type ScoreField,
} from "@/lib/interview-metrics";
import { prisma } from "@/lib/prisma";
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

const SCORE_FIELDS: ScoreField[] = [
  "contentScore",
  "technicalDepthScore",
  "behavioralStructureScore",
  "seniorityScore",
  "concisenessScore",
  "relevanceScore",
  "communicationClarityScore",
  "confidenceScore",
];

const COACH_ADVICE: Record<ScoreField, { focus: string; win: string }> = {
  contentScore: {
    focus: "Add specifics — name a tool, a number, an outcome in every answer.",
    win: "Your answers land with concrete detail.",
  },
  technicalDepthScore: {
    focus:
      "Go one layer deeper on the technical why — explain the trade-off, not just the choice.",
    win: "You're showing real technical reasoning.",
  },
  behavioralStructureScore: {
    focus:
      "Frame stories as Situation → Action → Result so the impact lands cleanly.",
    win: "Your stories follow a clear structure recruiters can score.",
  },
  seniorityScore: {
    focus: "Frame work at scope: who you led, what you owned, what changed.",
    win: "Your scope and ownership read at the level you're targeting.",
  },
  concisenessScore: {
    focus: "Keep answers to 1–2 minutes — trim filler and recap less.",
    win: "Your pacing keeps the interviewer engaged.",
  },
  relevanceScore: {
    focus: "Tie every answer back to the role you're interviewing for.",
    win: "Your answers connect directly to the role.",
  },
  communicationClarityScore: {
    focus:
      "Slow down at the start — set context in one sentence before the detail.",
    win: "Your answers are easy to follow first time.",
  },
  confidenceScore: {
    focus:
      'Reduce hedging language ("I think", "maybe") — make claims and back them up.',
    win: "You're claiming your impact without hedging.",
  },
};

function statusFromScore(score: number): DimensionRow["status"] {
  if (score >= 70) return "strong";
  if (score >= 45) return "watch";
  return "focus";
}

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

function metadataCluster(metadata: unknown): string | null {
  if (
    typeof metadata !== "object" ||
    metadata === null ||
    Array.isArray(metadata)
  ) {
    return null;
  }
  const cluster = (metadata as Record<string, unknown>).cluster;
  return typeof cluster === "string" && cluster.trim().length > 0
    ? cluster
    : null;
}

export default async function InterviewOverviewPage() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }
  const userId = session.user.id;

  const [allScores, recentSessions, activeSession] = await prisma.$transaction([
    prisma.interviewSessionScore.findMany({
      where: { session: { userId } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.interviewSession.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: {
        _count: { select: { transcripts: true, scores: true } },
        scores: { orderBy: { createdAt: "asc" } },
      },
    }),
    prisma.interviewSession.findFirst({
      where: { userId, status: { in: ["created", "active"] } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const averages = computeScoreAverages(allScores);
  const overall = computeOverallAverage(averages);
  const overallRounded =
    overall === null ? null : Math.max(0, Math.min(100, Math.round(overall)));
  const hasRuns = allScores.length > 0;

  if (!hasRuns) {
    return (
      <OverviewEmptyState
        title="No completed interviews yet"
        description="Run your first AI interview to unlock skill tracking, score trends, and personalised coach feedback."
        action={
          <PrimaryAction href="/interview/new">
            Start your first interview
          </PrimaryAction>
        }
      />
    );
  }

  // Per-run averages
  const sessionScoreAverages = recentSessions
    .map((s) => ({
      id: s.id,
      createdAt: s.createdAt,
      average:
        s.scores.length > 0
          ? computeOverallAverage(computeScoreAverages(s.scores))
          : null,
    }))
    .filter((entry) => entry.average !== null) as Array<{
    id: string;
    createdAt: Date;
    average: number;
  }>;

  const scored = sessionScoreAverages.length;
  const bestRunScore =
    scored > 0
      ? Math.round(Math.max(...sessionScoreAverages.map((e) => e.average)))
      : null;
  const latestRunScore =
    scored > 0 ? Math.round(sessionScoreAverages[0].average) : null;
  const totalRuns = recentSessions.length;

  const previousAvg =
    scored > 1
      ? sessionScoreAverages.slice(1).reduce((sum, e) => sum + e.average, 0) /
        (scored - 1)
      : null;
  const deltaVsPrevious =
    latestRunScore !== null && previousAvg !== null
      ? Math.round(latestRunScore - previousAvg)
      : null;

  const { verdict, helper } = deriveVerdict({
    score: overallRounded,
    delta: deltaVsPrevious,
    runs: scored,
    module: "interview",
  });

  const sideKpis: Kpi[] = [
    {
      label: "Latest run",
      value: latestRunScore ?? "—",
      suffix: latestRunScore === null ? undefined : "/100",
      delta:
        deltaVsPrevious === null
          ? undefined
          : {
              direction:
                deltaVsPrevious > 0
                  ? "up"
                  : deltaVsPrevious < 0
                    ? "down"
                    : "flat",
              label: `${deltaVsPrevious > 0 ? "+" : ""}${deltaVsPrevious} vs avg`,
            },
    },
    {
      label: "Personal best",
      value: bestRunScore ?? "—",
      suffix: bestRunScore === null ? undefined : "/100",
    },
    {
      label: "Total runs",
      value: totalRuns,
      hint: `${scored} scored`,
    },
  ];

  // Dimensions
  const dimensions: DimensionRow[] = SCORE_FIELDS.map((field) => {
    const value = averages[field];
    return {
      label: SCORE_LABELS[field],
      score: value === null ? 0 : Math.max(0, Math.min(100, value)),
      status: value === null ? "focus" : statusFromScore(value),
    };
  });

  // Recurring weak skill across runs
  const weakHits: Record<ScoreField, number> = SCORE_FIELDS.reduce(
    (acc, field) => ({ ...acc, [field]: 0 }),
    {} as Record<ScoreField, number>,
  );
  for (const s of recentSessions) {
    for (const score of s.scores) {
      for (const field of SCORE_FIELDS) {
        const v = (score as unknown as Record<string, number | null>)[field];
        if (typeof v === "number" && v < 50) {
          weakHits[field] += 1;
        }
      }
    }
  }
  const totalScoreRows = recentSessions.reduce(
    (sum, s) => sum + s.scores.length,
    0,
  );
  const recurringWeakSkill =
    SCORE_FIELDS.map((f) => ({ field: f, hits: weakHits[f] }))
      .filter((entry) => entry.hits > 0)
      .sort((a, b) => b.hits - a.hits)[0] ?? null;

  // Coach panel
  const sortedByScore = SCORE_FIELDS.map((f) => ({
    field: f,
    score: averages[f],
  }))
    .filter((s): s is { field: ScoreField; score: number } => s.score !== null)
    .sort((a, b) => b.score - a.score);
  const wins: CoachItem[] = sortedByScore
    .slice(0, 3)
    .filter((s) => s.score >= 65)
    .map((s) => ({
      text: COACH_ADVICE[s.field].win,
      meta: `${SCORE_LABELS[s.field]} ${Math.round(s.score)}`,
    }));
  const focus: CoachItem[] = sortedByScore
    .slice(-3)
    .reverse()
    .filter((s) => s.score < 70)
    .map((s) => ({
      text: COACH_ADVICE[s.field].focus,
      meta: `${SCORE_LABELS[s.field]} ${Math.round(s.score)}`,
    }));

  // Top recommendations: weakest dimension + recurring weakness + latest sub-50 score
  const recs: Recommendation[] = [];
  const weakest = sortedByScore[sortedByScore.length - 1];
  if (weakest && weakest.score < 70) {
    recs.push({
      id: "weakest",
      title: `Lift your ${SCORE_LABELS[weakest.field].toLowerCase()}`,
      detail: COACH_ADVICE[weakest.field].focus,
      priority: weakest.score < 45 ? "high" : "medium",
      effort: "quick",
      href: "/interview/new",
    });
  }
  if (recurringWeakSkill && recurringWeakSkill.field !== weakest?.field) {
    recs.push({
      id: "recurring",
      title: `${SCORE_LABELS[recurringWeakSkill.field]} keeps appearing in feedback`,
      detail: `Flagged in ${recurringWeakSkill.hits} of ${totalScoreRows} scored answers. ${COACH_ADVICE[recurringWeakSkill.field].focus}`,
      priority: "high",
      effort: "moderate",
      href: "/interview/new",
    });
  }
  if (totalRuns < 3) {
    recs.push({
      id: "volume",
      title: "Run two more interviews this week",
      detail:
        "Patterns and trends only get reliable after 3+ scored runs. Short reps beat long gaps.",
      priority: "medium",
      effort: "quick",
      href: "/interview/new",
    });
  }

  // Trend
  const trend: TrendPoint[] = [...sessionScoreAverages]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((entry, idx) => ({
      date: entry.createdAt.toISOString(),
      score: Math.round(entry.average),
      label: `#${idx + 1}`,
    }));

  // Recent runs (cap at 5)
  const recentList: RecentSession[] = recentSessions.slice(0, 5).map((s) => {
    const avg =
      s.scores.length > 0
        ? computeOverallAverage(computeScoreAverages(s.scores))
        : null;
    return {
      id: s.id,
      title:
        metadataCluster(s.metadata) ??
        `Interview · ${s.id.slice(0, 6).toUpperCase()}`,
      subtitle: `${s._count.transcripts} turns`,
      date: formatRelativeDate(s.createdAt),
      score: avg === null ? null : Math.round(avg),
      status: s.status === "completed" ? undefined : s.status,
      href: `/interview/${s.id}/results`,
    };
  });

  // Recurring weak summary row (Zone 2 signal)
  const signalRows = recurringWeakSkill
    ? [
        {
          label: SCORE_LABELS[recurringWeakSkill.field],
          value: `flagged ${recurringWeakSkill.hits}/${totalScoreRows}`,
          hint: "across recent scored answers",
          tone: "warn" as const,
        },
      ]
    : [];

  return (
    <OverviewShell>
      {/* Zone 1 — STATE */}
      <Hero
        score={overallRounded}
        verdict={verdict}
        helper={helper}
        delta={
          deltaVsPrevious === null
            ? undefined
            : {
                direction:
                  deltaVsPrevious > 0
                    ? "up"
                    : deltaVsPrevious < 0
                      ? "down"
                      : "flat",
                label: `${deltaVsPrevious > 0 ? "+" : ""}${deltaVsPrevious}`,
              }
        }
        sideKpis={sideKpis}
      />

      {activeSession ? (
        <ActiveRunCallout
          title="You have an interview in progress"
          description="Resume to keep your session going"
          href={`/interview/${activeSession.id}`}
          cta="Resume"
          tone="warn"
        />
      ) : null}

      {/* Zone 2 — DIAGNOSIS */}
      <ZoneHeader title="Diagnosis" subtitle="What's working, what isn't" />

      <TrendCard
        title="Readiness over time"
        description="Average score per scored interview, oldest to newest."
        data={trend}
        unit="readiness"
      />

      <DimensionsCard
        title="Skill breakdown"
        description="Average across all scored runs."
        rows={dimensions}
      />

      {signalRows.length > 0 ? (
        <SignalList
          title="Recurring patterns"
          description="Skills the scorer keeps flagging — fix here first for biggest gains."
          rows={signalRows}
        />
      ) : null}

      <CoachPanel wins={wins} focus={focus} />

      {/* Zone 3 — ACTION */}
      <ZoneHeader title="Next" subtitle="What to do this week" />

      <RecommendationsCard
        description="Prioritised by impact. Tackle in order."
        items={recs}
      />

      <RecentSessionsCard
        title="Recent runs"
        description="Open any run to see the transcript, per-question scoring, and coach notes."
        sessions={recentList}
      />

      <Section
        title="Keep going"
        action={
          <div className="flex gap-2">
            <SecondaryAction href="/interview/history">
              View history
            </SecondaryAction>
            <PrimaryAction href="/interview/new">
              Start new interview
            </PrimaryAction>
          </div>
        }
      >
        <p className="text-[13px] leading-relaxed text-[#6B7780]">
          Three runs per week is a healthy cadence. Each scored run feeds the
          trend, breakdown, and recommendations above.
        </p>
      </Section>
    </OverviewShell>
  );
}
