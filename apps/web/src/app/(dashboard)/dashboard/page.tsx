import { redirect } from "next/navigation";

import { StudentDashboard } from "@/components/dashboard/student-dashboard";
import { ResumeTourBanner } from "@/components/tour/ResumeTourBanner";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { getUserAnalysisSessions } from "@/lib/cv/analysisQueries";
import { getMembershipForUser } from "@/lib/server/organizations";
import {
  toCVSessionPayload,
  buildCVOverviewInsights,
  type CVSessionPayload,
} from "@/lib/cv/history-insights";
import {
  getSpeechHistory,
  getSpeechStats,
} from "@/lib/server/speech-data";
import {
  calculateStats,
  type SimulationOverviewSession,
} from "@/lib/simulations/overview-insights";
import {
  computeOverallAverage as computeInterviewOverallAverage,
  computeScoreAverages,
  computeSnapshotAverage,
} from "@/lib/interview-metrics";
import {
  buildBannerStats,
  buildTodayTarget,
  buildDailyGoal,
  buildCareerPathHeuristic,
  buildCoachTip,
  buildPathway,
  buildWorkReadiness,
  buildModuleCards,
  buildStreak,
  buildInterviewWeeklyScores,
  buildInterviewSkillScores,
  buildInterviewTypeStats,
  buildActivityByDay,
  buildWeeklyGoals,
} from "@/lib/dashboard/new-dashboard-helpers";
import type { CVAnalysisSessionWithData } from "@/types/cv";
import type { HistoryEntry } from "@/types/speech-analysis";

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function readString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function formatClusterRole(cluster?: string | null, role?: string | null) {
  return `${cluster ?? "General Cluster"} - ${role ?? "General Role"}`;
}

function formatSpeechDuration(seconds?: number | null) {
  const totalSeconds = Number.isFinite(seconds)
    ? Math.max(0, Math.round(Number(seconds)))
    : 0;
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const remainingSeconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes} Min ${remainingSeconds} Sec`;
}

function extractCvTargetContext(session: CVAnalysisSessionWithData): {
  cluster: string | null;
  role: string | null;
} {
  const metadata = asRecord(session.analysis?.analysis_data?.analysis?.metadata);
  if (!metadata) {
    return { cluster: null, role: null };
  }

  const cluster =
    readString(metadata.target_focus) ??
    readString(metadata.job_cluster) ??
    readString(metadata.cluster);
  const role =
    readString(metadata.target_role) ??
    readString(metadata.job_role) ??
    readString(metadata.jobRole) ??
    readString(metadata.role);

  return { cluster, role };
}

function extractInterviewContext(metadata: unknown): {
  cluster: string | null;
  role: string | null;
} {
  const root = asRecord(metadata);
  if (!root) {
    return { cluster: null, role: null };
  }

  const dynamicVariables = asRecord(root.dynamicVariables);
  const cluster =
    readString(root.cluster) ?? readString(dynamicVariables?.cluster);
  const role =
    readString(root.job_role) ??
    readString(root.jobRole) ??
    readString(root.role) ??
    readString(dynamicVariables?.job_role) ??
    readString(dynamicVariables?.jobRole) ??
    readString(dynamicVariables?.role);

  return { cluster, role };
}

export default async function DashboardPage() {
  const session = await getServerSession();

  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const userId = session.user.id;
  const membership = await getMembershipForUser(userId);
  const organizationId = membership.organizationId;

  // Staff users (TEACHER / ORG_ADMIN) don't use the student dashboard —
  // redirect them to the Manage overview which is their home page.
  if (membership.role === "ORG_ADMIN" || membership.role === "TEACHER") {
    redirect("/curriculum/manage");
  }

  // Students must complete onboarding before accessing the dashboard.
  const onboardingProfile = await prisma.userProfile.findUnique({
    where: { userId },
    select: { onboardingCompleted: true },
  });
  if (!onboardingProfile?.onboardingCompleted) {
    redirect("/onboarding");
  }

  const [
    cvSessions,
    speechHistoryResult,
    speechStats,
    simulationAndInterviewData,
    userRecord,
    creditWallet,
    speechSessionCount,
    lessonsStarted,
    cvBuilderDrafts,
  ] = await Promise.all([
    getUserAnalysisSessions(userId, organizationId),
    getSpeechHistory(userId, organizationId, { limit: 50, sortBy: "date" }),
    getSpeechStats(userId, organizationId, "month"),
    prisma.$transaction([
      prisma.simulationSession.findMany({
        where: { userId, organizationId },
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
                      score: true,
                      maxScore: true,
                      createdAt: true,
                      breakdown: true,
                    },
                  },
                },
              },
            },
          },
        },
      }),
      prisma.interviewSession.count({ where: { userId, organizationId } }),
      prisma.interviewSessionScore.findMany({
        where: { session: { userId, organizationId } },
        orderBy: { createdAt: "asc" },
      }),
      prisma.interviewSession.findMany({
        where: { userId, organizationId },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: {
          scores: { orderBy: { createdAt: "desc" }, take: 1 },
          _count: { select: { transcripts: true, scores: true } },
        },
      }),
    ]),
    prisma.user.findUnique({ where: { id: userId }, select: { image: true } }),
    prisma.creditWallet.findUnique({ where: { userId } }),
    // Separate full count — not derived from the paginated history fetch above
    prisma.speechCoachSession.count({ where: { userId, organizationId } }),
    prisma.studentLessonProgress.count({ where: { userId } }),
    prisma.cVBuilderDraft.count({ where: { userId } }),
  ]);

  const [
    rawSimulations,
    interviewSessionCount,
    interviewScores,
    interviewRecentSessions,
  ] = simulationAndInterviewData;

  const simulations: SimulationOverviewSession[] = rawSimulations.map((sim) => ({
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

  const cvPayloads = cvSessions
    .map(toCVSessionPayload)
    .filter((payload): payload is CVSessionPayload => Boolean(payload));
  const cvInsights = buildCVOverviewInsights(cvPayloads);

  const speechHistory = speechHistoryResult.entries;
  const interviewAverages = computeScoreAverages(interviewScores);
  const interviewAverageScore = computeInterviewOverallAverage(interviewAverages);
  const interviewRecentSummary = interviewRecentSessions.map((session) => ({
    ...extractInterviewContext(session.metadata),
    id: session.id,
    status: session.status,
    createdAt: session.createdAt.toISOString(),
    transcripts: session._count.transcripts,
    scores: session._count.scores,
    latestScore: session.scores.length
      ? computeSnapshotAverage(session.scores[0])
      : null,
  }));

  const simulationStats = calculateStats(simulations);

  const activities = buildActivityFeed({
    cvSessions,
    speechHistory,
    simulations,
    interviewSessions: interviewRecentSummary,
  });

  // Full-history activity list (unsliced per source) used for streak/goal
  // calculations so day-counting is not artificially capped.
  // NOTE: speechHistory is capped at 50 and interviewRecentSummary at take:5,
  // so streaks/goals are approximate. The caps are intentional to limit query
  // cost — for exact streaks, a dedicated aggregate query would be needed.
  const allActivities = buildActivityFeed({
    cvSessions,
    speechHistory,
    simulations,
    interviewSessions: interviewRecentSummary,
    slicePerSource: false,
  });

  // ── New dashboard derived data ──
  const stats = {
    lessonsStarted,
    cvBuilderDrafts,
    cvAnalyses: cvPayloads.length,
    speechSessions: speechSessionCount,
    simulationRuns: simulations.length,
    interviewSessions: interviewSessionCount,
    avgCvScore: cvInsights.averageScore,
    avgSpeechScore: speechStats.averageScore,
    avgSimulationScore: Number.isFinite(simulationStats.averageScore)
      ? simulationStats.averageScore
      : null,
    avgInterviewScore:
      typeof interviewAverageScore === "number" ? interviewAverageScore : null,
  };

  const streak = buildStreak(allActivities);
  const rawCreditBalance = creditWallet
    ? creditWallet.creditsMonthly - creditWallet.creditsUsed + (creditWallet.bonusCredits ?? 0)
    : null;
  const creditBalance = rawCreditBalance !== null && Number.isFinite(rawCreditBalance) ? rawCreditBalance : 0;

  const careerPath = buildCareerPathHeuristic({
    cvSessions: cvSessions.map((entry) => extractCvTargetContext(entry)),
    interviewSessions: interviewRecentSessions.map((entry) =>
      extractInterviewContext(entry.metadata),
    ),
    stats,
  });

  const creditSummary = {
    balance: creditBalance,
    streak,
  };

  return (
    <>
      <StudentDashboard
        firstName={session.user.name?.split(" ")[0] ?? "Student"}
        userName={session.user.name ?? session.user.email ?? "Student"}
        userImage={userRecord?.image ?? null}
        stats={stats}
        creditSummary={creditSummary}
        careerPath={careerPath}
        pathway={buildPathway(stats, careerPath)}
        bannerStats={buildBannerStats(allActivities, stats, creditSummary)}
        todayTarget={buildTodayTarget(allActivities)}
        dailyGoal={buildDailyGoal(allActivities)}
        coachTip={buildCoachTip(stats)}
        workReadiness={buildWorkReadiness(stats)}
        moduleCards={buildModuleCards(stats)}
        activities={activities}
        latestCvSessionId={cvSessions[0]?.id ?? null}
        interviewWeeklyScores={buildInterviewWeeklyScores(interviewScores)}
        interviewSkillScores={buildInterviewSkillScores(interviewAverages)}
        interviewTypeStats={buildInterviewTypeStats(interviewRecentSessions)}
        activityByDay={buildActivityByDay(allActivities)}
        weeklyGoals={buildWeeklyGoals(allActivities)}
      />
      <ResumeTourBanner />
    </>
  );
}

function buildActivityFeed({
  cvSessions,
  speechHistory,
  simulations,
  interviewSessions,
  slicePerSource = true,
}: {
  cvSessions: CVAnalysisSessionWithData[];
  speechHistory: HistoryEntry[];
  simulations: SimulationOverviewSession[];
  interviewSessions: Array<{
    cluster: string | null;
    role: string | null;
    id: string;
    status: string;
    createdAt: string;
    transcripts: number;
    scores: number;
    latestScore: number | null;
  }>;
  /** When false, all items are included (used for streak/goal calculations). */
  slicePerSource?: boolean;
}) {
  const cvSource = slicePerSource ? cvSessions.slice(0, 3) : cvSessions;
  const cvEvents = cvSource.map((session) => {
    const targetContext = extractCvTargetContext(session);
    const resumeName = session.file_name ?? "Resume";

    return {
      id: `cv-${session.id}`,
      type: "cv" as const,
      title: `Resume Analysis with ${resumeName} for ${formatClusterRole(
        targetContext.cluster,
        targetContext.role
      )}`,
      timestamp: session.updated_at,
      status: session.status,
    };
  });

  const speechSource = slicePerSource ? speechHistory.slice(0, 3) : speechHistory;
  const speechEvents = speechSource.map((entry) => {
    const durationLabel = formatSpeechDuration(entry.duration);

    return {
      id: `speech-${entry.id}`,
      type: "speech" as const,
      title: `Speech Analysis for ${formatClusterRole(
        entry.cluster,
        entry.jobRole
      )} for ${durationLabel}`,
      timestamp: entry.timestamp,
      status: entry.overallScore ? "Completed" : undefined,
    };
  });

  const simSource = slicePerSource ? simulations.slice(0, 3) : simulations;
  const simulationEvents = simSource.map((sim) => ({
    id: `sim-${sim.id}`,
    type: "simulation" as const,
    title: `Work Simulation for ${formatClusterRole(sim.cluster, sim.role)}`,
    timestamp: sim.createdAt.toISOString(),
    status: sim.generationJob?.status ?? undefined,
  }));

  const interviewSource = slicePerSource ? interviewSessions.slice(0, 3) : interviewSessions;
  const interviewEvents = interviewSource.map((session) => ({
    id: `interview-${session.id}`,
    type: "interview" as const,
    title: `Interview for ${formatClusterRole(session.cluster, session.role)}`,
    timestamp: session.createdAt,
    status: session.status,
  }));

  return [...cvEvents, ...speechEvents, ...simulationEvents, ...interviewEvents]
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
}
