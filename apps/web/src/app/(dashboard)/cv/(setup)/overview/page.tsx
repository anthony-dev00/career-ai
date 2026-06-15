import { redirect } from "next/navigation";

import { getServerSession } from "@/lib/auth/server";
import {
  buildCVOverviewInsights,
  toCVSessionPayload,
  type CVSessionPayload,
} from "@/lib/cv/history-insights";
import { getUserAnalysisSessions } from "@/lib/cv/analysisQueries";
import { getMembershipForUser } from "@/lib/server/organizations";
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

export default async function CVOverviewPage() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  let membership;
  try {
    membership = await getMembershipForUser(session.user.id);
  } catch {
    redirect("/dashboard");
  }
  if (!membership) redirect("/dashboard");

  const [sessions, processingSession] = await Promise.all([
    getUserAnalysisSessions(session.user.id, membership.organizationId),
    prisma.cVAnalysisSession.findFirst({
      where: {
        userId: session.user.id,
        status: { in: ["pending", "processing"] },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, fileName: true, status: true },
    }),
  ]);

  const payloads = sessions
    .map(toCVSessionPayload)
    .filter((item): item is CVSessionPayload => Boolean(item));

  if (payloads.length === 0 && !processingSession) {
    return (
      <OverviewEmptyState
        title="No resume analyses yet"
        description="Upload your resume to get instant ATS, content, and structure feedback — plus a prioritised edit list."
        action={<PrimaryAction href="/cv/new">Upload your resume</PrimaryAction>}
      />
    );
  }

  const insights = buildCVOverviewInsights(payloads);

  const { verdict, helper } = deriveVerdict({
    score: insights.averageScore,
    delta: insights.scoreDelta,
    runs: insights.totalAnalyses,
    module: "cv",
  });

  const sideKpis: Kpi[] = [
    {
      label: "Latest",
      value: insights.latestScore || "—",
      suffix: insights.latestScore ? "/100" : undefined,
      delta:
        insights.scoreDelta === 0
          ? { direction: "flat", label: "no change" }
          : {
              direction: insights.scoreDelta > 0 ? "up" : "down",
              label: `${insights.scoreDelta > 0 ? "+" : ""}${insights.scoreDelta} vs avg`,
            },
    },
    { label: "Personal best", value: insights.bestScore || "—", suffix: insights.bestScore ? "/100" : undefined },
    {
      label: "Coach notes",
      value: insights.totalRecommendations,
      hint: `${insights.totalIssues} robot snag${insights.totalIssues === 1 ? "" : "s"}`,
    },
  ];

  const trend: TrendPoint[] = insights.scoreSeries.map((p, idx) => ({
    date: p.date,
    score: p.score,
    label: `#${idx + 1}`,
  }));

  const dimensions: DimensionRow[] = insights.sectionScores
    .slice(0, 8)
    .map((s) => ({
      label: s.section,
      score: s.score,
      status: statusFromScore(s.score),
    }));

  const recentList: RecentSession[] = payloads.slice(0, 5).map((p) => ({
    id: p.id,
    title: p.fileName ?? `Analysis · ${p.id.slice(0, 6).toUpperCase()}`,
    date: formatRelativeDate(p.createdAt),
    score: p.overallScore === null ? null : Math.round(p.overallScore),
    href: `/cv/${p.id}/results`,
  }));

  // Coach panel from insights.coachFeedback
  const wins: CoachItem[] = insights.coachFeedback
    .filter((f) => f.tone === "positive")
    .slice(0, 3)
    .map((f) => ({ text: f.text }));
  const focus: CoachItem[] = insights.coachFeedback
    .filter((f) => f.tone === "info")
    .slice(0, 3)
    .map((f) => ({ text: f.text }));

  // Recommendations from insights.nextSteps + recommendation matrix priority hints
  const priorityRecs = insights.recommendationPriorityDistribution
    .filter((p) => p.count > 0)
    .sort((a, b) => b.count - a.count);
  const recs: Recommendation[] = [];

  // First two from nextSteps (concrete actions)
  insights.nextSteps.slice(0, 2).forEach((step) => {
    if (step.completed) return;
    recs.push({
      id: step.id,
      title: step.label,
      priority: "medium",
      effort: "quick",
      href: insights.latestSessionId ? `/cv/${insights.latestSessionId}/results` : "/cv/new",
    });
  });

  // ATS flag callout if present
  const topAtsSection = insights.atsFlagsBySection[0];
  if (topAtsSection && topAtsSection.count > 0) {
    recs.push({
      id: "ats",
      title: `Fix ATS flags on ${topAtsSection.section.toLowerCase()}`,
      detail: `${topAtsSection.count} applicant-tracking-system flag${topAtsSection.count === 1 ? "" : "s"} on this section — fix to improve recruiter visibility.`,
      priority: topAtsSection.count >= 3 ? "high" : "medium",
      effort: "quick",
      href: insights.latestSessionId ? `/cv/${insights.latestSessionId}/results` : "/cv/new",
    });
  }

  // High-priority recommendation count nudge
  const highCount = priorityRecs.find((p) => /high|critical/i.test(p.priority))?.count ?? 0;
  if (highCount > 0 && recs.length < 3) {
    recs.push({
      id: "high-recs",
      title: `Work through ${highCount} high-priority recommendation${highCount === 1 ? "" : "s"}`,
      detail: "These have the biggest impact on overall score. Quick wins first.",
      priority: "high",
      effort: "moderate",
      href: insights.latestSessionId ? `/cv/${insights.latestSessionId}/results` : "/cv/new",
    });
  }

  // Section detection signal
  const sectionsFoundRows = insights.sectionsFound.slice(0, 8).map((s) => ({
    label: s.label,
    value:
      s.status === "complete" ? "Found" : s.status === "warning" ? "Partial" : "Missing",
    tone:
      s.status === "complete"
        ? ("good" as const)
        : s.status === "warning"
          ? ("warn" as const)
          : ("warn" as const),
  }));

  // ATS flag rows
  const atsRows = insights.atsFlagsBySection.slice(0, 5).map((flag) => ({
    label: flag.section,
    value: `${flag.count} flag${flag.count === 1 ? "" : "s"}`,
    tone: flag.count >= 3 ? ("warn" as const) : ("neutral" as const),
  }));

  return (
    <OverviewShell>
      {/* Zone 1 — STATE */}
      <Hero
        score={insights.averageScore || null}
        verdict={verdict}
        helper={helper}
        delta={
          insights.scoreDelta === 0
            ? { direction: "flat", label: "0" }
            : {
                direction: insights.scoreDelta > 0 ? "up" : "down",
                label: `${insights.scoreDelta > 0 ? "+" : ""}${insights.scoreDelta}`,
              }
        }
        sideKpis={sideKpis}
      />

      {processingSession ? (
        <ActiveRunCallout
          title={`Analysing ${processingSession.fileName ?? "your resume"}`}
          description="Results will appear here as soon as the analysis is ready."
          href={`/cv/${processingSession.id}`}
          cta="View progress"
          tone="info"
        />
      ) : null}

      {/* Zone 2 — DIAGNOSIS */}
      <ZoneHeader title="Diagnosis" subtitle="Where your resume is sharp and where it bleeds points" />

      <TrendCard
        title="Score over time"
        description="Overall analysis score per uploaded revision."
        data={trend}
        unit="score"
      />

      <DimensionsCard
        title="Section health"
        description="Average score per resume section, across all analyses."
        rows={dimensions}
      />

      {atsRows.length > 0 ? (
        <SignalList
          title="Robot snags by section"
          description="Sections an applicant-tracking-system most often can't read cleanly."
          rows={atsRows}
        />
      ) : null}

      {sectionsFoundRows.length > 0 ? (
        <SignalList
          title="Sections detected"
          description="Whether each standard resume section was found in your latest revision."
          rows={sectionsFoundRows}
        />
      ) : null}

      <CoachPanel wins={wins} focus={focus} />

      {/* Zone 3 — ACTION */}
      <ZoneHeader title="Try this next" subtitle="Concrete edits, ordered by impact" />

      <RecommendationsCard
        description="Tackle in order. Re-upload after each pass to see your scores move."
        items={recs}
      />

      <RecentSessionsCard
        title="Recent analyses"
        description="Open any analysis to see the full breakdown and recommendations."
        sessions={recentList}
      />

      <Section
        title="Keep going"
        action={
          <div className="flex gap-2">
            <SecondaryAction href="/cv/history">View history</SecondaryAction>
            <PrimaryAction href="/cv/new">Upload new revision</PrimaryAction>
          </div>
        }
      >
        <p className="text-[13px] leading-relaxed text-[#6B7780]">
          Treat your CV as iterative. Fix the weakest section, re-upload, watch
          the score move. Two passes a week beats one big rewrite.
        </p>
      </Section>
    </OverviewShell>
  );
}
