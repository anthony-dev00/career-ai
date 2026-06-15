"use client";

import type { ComponentType } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Info,
  Lock,
  MessageSquare,
  Mic,
  Play,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@instructure/ui";

import { TrophyIcon } from "@/components/icon/TrophyIcon";
import { cn } from "@/lib/utils";
import { MilestoneDashboardPanel } from "@/components/dashboard/MilestoneDashboardPanel";
import type { CVOverviewInsights } from "@/lib/cv/history-insights";
import type { AggregatedInsights } from "@/lib/speech/history-insights";
import type { SimulationScoreTrendPoint } from "@/components/simulation/analytics/SimulationScoreTrend";
import type { SessionTypePerformancePoint } from "@/components/simulation/analytics/SessionTypePerformanceChart";
import type { InteractionMetricPoint } from "@/components/simulation/analytics/InteractionMetricRadar";
import type { InteractionInsightsSummary } from "@/lib/simulations/overview-insights";
import type { AggregateMilestone } from "@/app/api/curriculum/milestones/route";

type ScoreSeriesPoint = {
  date: string;
  score: number;
  issues: number;
  recommendations: number;
};

type PerformanceAreas = {
  pace: { status: "good" | "needs-work" | "poor"; average: number };
  clarity: { status: "good" | "needs-work" | "poor"; average: number };
  confidence: { status: "good" | "needs-work" | "poor"; average: number };
  consistency: { status: "good" | "needs-work" | "poor"; variance: number };
};

type SceneTypeSummary = Array<{
  key: string;
  label: string;
  helper: string;
  average: number | null;
}>;

type ActivityItem = {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  type: "cv" | "speech" | "simulation" | "interview";
  status?: string;
};

type TrendPoint = {
  label: string;
  value: number;
};

type TodayTargetModule = "simulation" | "interview" | "speech" | "cv";

const TODAY_TARGET_PRIORITY: TodayTargetModule[] = [
  "simulation",
  "interview",
  "speech",
  "cv",
];

const TODAY_TARGET_META: Record<
  TodayTargetModule,
  {
    practiceTitle: string;
    href: string;
    ctaLabel: string;
  }
> = {
  // Audit fix: softened the imperative robotic copy. Reads like a suggestion,
  // not a chore checklist.
  simulation: {
    practiceTitle: "Try a workplace simulation",
    href: "/simulations/new",
    ctaLabel: "Start Simulation",
  },
  interview: {
    practiceTitle: "Practice an interview question",
    href: "/interview/new",
    ctaLabel: "Start Interview",
  },
  speech: {
    practiceTitle: "Record a quick speech drill",
    href: "/speech/coach",
    ctaLabel: "Start Speech Coach",
  },
  cv: {
    practiceTitle: "Refine your résumé",
    href: "/cv/new",
    ctaLabel: "Start Resume Analysis",
  },
};

const MODULE_TIP_TEXT: Record<
  ActivityItem["type"],
  { title: string; body: string }
> = {
  cv: {
    title: "Resume Tip!",
    body: "Start with uploading your resume and we will have your score graph.",
  },
  speech: {
    title: "Speech Tip!",
    body: "Run your first speech coach session and we will plot your trend.",
  },
  simulation: {
    title: "Simulation Tip!",
    body: "Start a work simulation and we will chart your readiness trend.",
  },
  interview: {
    title: "Interview Tip!",
    body: "Start an AI interview session and we will chart your score trend.",
  },
};

interface OverviewSectionProps {
  userName?: string | null;
  stats: {
    cvAnalyses: number;
    speechSessions: number;
    simulationRuns: number;
    interviewSessions: number;
    avgCvScore: number;
    avgSpeechScore: number;
    avgSimulationScore: number | null;
    avgInterviewScore: number | null;
  };
  cv: {
    insights: CVOverviewInsights;
  };
  speech: {
    stats: {
      totalSessions: number;
      averageScore: number;
      bestScore: number;
    };
    latestScore: number;
    scoreDelta: number;
    scoreSeries: ScoreSeriesPoint[];
    aggregated: AggregatedInsights;
    performanceAreas: PerformanceAreas;
  };
  simulations: {
    stats: {
      totalRuns: number;
      readyRuns: number;
      runningRuns: number;
      averageScore: number;
    };
    scoreHistory: SimulationScoreTrendPoint[];
    sessionPerformance: SessionTypePerformancePoint[];
    sceneTypeSummary: SceneTypeSummary;
    interactionInsights: InteractionInsightsSummary;
    interactionMetrics: InteractionMetricPoint[];
  };
  interview: {
    stats: {
      totalSessions: number;
      averageScore: number | null;
      transcripts: number;
      webhooks: number;
    };
    timeline: Array<{
      label: string;
      overall: number | null;
      createdAt?: string;
    }>;
    recentSessions: Array<{
      id: string;
      status: string;
      createdAt: string;
      transcripts: number;
      scores: number;
      latestScore: number | null;
    }>;
    metricAverages: Array<{
      key: string;
      label: string;
      value: number;
    }>;
  };
  activities: ActivityItem[];
  milestones?: AggregateMilestone[];
}

export function OverviewSection({
  userName,
  stats,
  cv,
  speech,
  simulations,
  interview,
  activities,
  milestones,
}: OverviewSectionProps) {
  const greetingName = userName?.split(" ")[0] ?? "there";

  const averageScores = [
    stats.avgCvScore,
    stats.avgSpeechScore,
    stats.avgSimulationScore,
    stats.avgInterviewScore,
  ].filter(
    (value): value is number =>
      typeof value === "number" && Number.isFinite(value),
  );

  const overallMomentum = averageScores.length
    ? Math.round(
        averageScores.reduce((sum, value) => sum + value, 0) /
          averageScores.length,
      )
    : 0;

  const todayTarget = buildTodayTarget({ activities });
  const streak = buildStreak(activities);
  const readiness = buildWorkReadiness({
    stats,
    speech,
    simulations,
    interview,
  });

  const confidenceBreakdown = [
    {
      label: "AI Interview",
      value: clampScore(Math.round(stats.avgInterviewScore ?? 0)),
    },
    {
      label: "Work Simulation",
      value: clampScore(Math.round(stats.avgSimulationScore ?? 0)),
    },
    {
      label: "Speech Coach",
      value: clampScore(Math.round(stats.avgSpeechScore || 0)),
    },
    {
      label: "Resume Review",
      value: clampScore(Math.round(stats.avgCvScore || 0)),
    },
  ];

  const confidenceScore = confidenceBreakdown.length
    ? Math.round(
        confidenceBreakdown.reduce((sum, item) => sum + item.value, 0) /
          confidenceBreakdown.length,
      )
    : 0;

  const aiInterviewTrend: TrendPoint[] = interview.timeline
    .filter(
      (item): item is { label: string; overall: number } =>
        typeof item.overall === "number" && Number.isFinite(item.overall),
    )
    .map((item) => ({ label: item.label, value: Math.round(item.overall) }));

  const simulationTrend: TrendPoint[] = simulations.scoreHistory.map(
    (item) => ({
      label: item.date,
      value: clampScore(item.score),
    }),
  );

  const cvTrend: TrendPoint[] = cv.insights.scoreSeries.map((point) => ({
    label: point.date,
    value: clampScore(point.score),
  }));

  const speechTrend: TrendPoint[] = speech.scoreSeries.map((point) => ({
    label: point.date,
    value: clampScore(point.score),
  }));

  const overallTrend: TrendPoint[] = (() => {
    const allPoints = [
      ...cvTrend.map((p) => ({ ...p, source: "cv" as const })),
      ...speechTrend.map((p) => ({ ...p, source: "speech" as const })),
      ...simulationTrend.map((p) => ({ ...p, source: "simulation" as const })),
      ...aiInterviewTrend.map((p) => ({ ...p, source: "interview" as const })),
    ];
    if (allPoints.length === 0) {
      return [
        { label: "Week 1", value: 0 },
        { label: "Week 2", value: 0 },
        { label: "Week 3", value: 0 },
        { label: "Week 4", value: 0 },
      ];
    }
    const byLabel = new Map<string, number[]>();
    for (const point of allPoints) {
      const existing = byLabel.get(point.label) ?? [];
      existing.push(point.value);
      byLabel.set(point.label, existing);
    }
    return Array.from(byLabel.entries())
      .slice(-8)
      .map(([label, values]) => ({
        label,
        value: Math.round(values.reduce((a, b) => a + b, 0) / values.length),
      }));
  })();

  const moduleTrends: Array<{
    key: ActivityItem["type"];
    label: string;
    href: string;
    data: TrendPoint[];
  }> = [
    {
      key: "cv",
      label: "Resume Review",
      href: "/cv/new",
      data: cv.insights.scoreSeries.map((point) => ({
        label: point.date,
        value: clampScore(point.score),
      })),
    },
    {
      key: "speech",
      label: "Speech Coach",
      href: "/speech/coach",
      data: speech.scoreSeries.map((point) => ({
        label: point.date,
        value: clampScore(point.score),
      })),
    },
    {
      key: "simulation",
      label: "Work Simulation",
      href: "/simulations/new",
      data: simulationTrend,
    },
    {
      key: "interview",
      label: "AI Interview",
      href: "/interview/new",
      data: aiInterviewTrend,
    },
  ];

  return (
    <div className="min-h-full bg-[#f4f7fb] p-4 md:p-6 lg:p-8">
      <div className="space-y-6">
        <header className="space-y-1">
          <p className="text-lg font-semibold text-slate-900">
            Good Morning, {greetingName}
          </p>
          <p className="text-sm text-slate-600">
            Today is a great day to practice and improve your skills
          </p>
        </header>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <StatCard
            tone="primary"
            label="Overall Momentum"
            value={`${overallMomentum}`}
            helper="Blended across all four workstreams"
            icon={BarChart3}
          />
          <StatCard
            tone="success"
            label="Resume Analyzed"
            value={stats.cvAnalyses.toLocaleString().padStart(2, "0")}
            helper={`Avg ${Math.round(stats.avgCvScore || 0)}/100`}
            icon={FileText}
          />
          <StatCard
            tone="danger"
            label="Speech Sessions"
            value={stats.speechSessions.toLocaleString()}
            helper={`Avg ${Math.round(stats.avgSpeechScore || 0)}/100`}
            icon={Mic}
          />
          <StatCard
            tone="warning"
            label="Simulations"
            value={stats.simulationRuns.toLocaleString()}
            helper={
              Number.isFinite(stats.avgSimulationScore ?? NaN)
                ? `Avg ${Math.round(stats.avgSimulationScore ?? 0)}/100`
                : "No scored runs"
            }
            icon={Play}
          />
          <StatCard
            tone="info"
            label="AI Interviews"
            value={stats.interviewSessions.toLocaleString()}
            helper={
              typeof stats.avgInterviewScore === "number"
                ? `Avg ${Math.round(stats.avgInterviewScore)}/100`
                : "Awaiting scores"
            }
            icon={MessageSquare}
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <TodayTargetCard target={todayTarget} />
            <WorkReadinessCard readiness={readiness} />
            <OverallScoreTrendCard trendData={overallTrend} />
          </div>

          <div className="space-y-6">
            <RankCard level={Math.max(1, Math.round(overallMomentum / 7))} />
            <StreakCard streak={streak} />
            <ConfidenceCard
              score={confidenceScore}
              breakdown={confidenceBreakdown}
            />
          </div>
        </div>

        {/* Milestone tracker — only shown when the student has goal plans */}
        {milestones && milestones.length > 0 && (
          <div>
            <p className="mb-3 text-lg font-semibold text-slate-900">
              Goal Milestones
            </p>
            <MilestoneDashboardPanel milestones={milestones} />
          </div>
        )}

        <div className="grid items-stretch gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <RecentActivityCard activities={activities} className="h-full" />
          <ModuleTrendsCard trends={moduleTrends} className="h-full" />
        </div>
      </div>
    </div>
  );
}

function StatCard({
  tone,
  label,
  value,
  helper,
  icon: Icon,
}: {
  tone: "primary" | "success" | "danger" | "warning" | "info";
  label: string;
  value: string;
  helper: string;
  icon: ComponentType<{ className?: string }>;
}) {
  const toneClasses = {
    primary: {
      card: "bg-linear-to-t from-[#1e3a8a] to-[#335dd3] text-white",
      icon: "bg-white/10 text-white",
      value: "text-white",
      helper: "text-white/80",
      label: "text-white/90",
    },
    success: {
      card: "bg-white/80 text-slate-700",
      icon: "bg-emerald-500 text-white",
      value: "text-emerald-500",
      helper: "text-slate-500",
      label: "text-slate-600",
    },
    danger: {
      card: "bg-white/80 text-slate-700",
      icon: "bg-rose-500 text-white",
      value: "text-rose-500",
      helper: "text-slate-500",
      label: "text-slate-600",
    },
    warning: {
      card: "bg-white/80 text-slate-700",
      icon: "bg-amber-400 text-white",
      value: "text-amber-500",
      helper: "text-slate-500",
      label: "text-slate-600",
    },
    info: {
      card: "bg-white/80 text-slate-700",
      icon: "bg-blue-500 text-white",
      value: "text-blue-500",
      helper: "text-slate-500",
      label: "text-slate-600",
    },
  }[tone];

  return (
    <div
      className={cn(
        "relative rounded-[12px] border-2 border-white/60 p-5 shadow-sm",
        toneClasses.card,
      )}
    >
      <div
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-lg",
          toneClasses.icon,
        )}
      >
        <Icon className="h-5 w-5" />
      </div>
      <div className="mt-4 space-y-1">
        <p className={cn("text-sm font-medium", toneClasses.label)}>{label}</p>
        <p className={cn("text-2xl font-semibold", toneClasses.value)}>
          {value}
        </p>
        <p className={cn("text-xs", toneClasses.helper)}>{helper}</p>
      </div>
    </div>
  );
}

function TodayTargetCard({
  target,
}: {
  target: {
    title: string;
    subtitle: string;
    practiceTitle: string;
    practiceLabel: string;
    nextLabel: string;
    nextValue: string;
    ctaLabel: string;
    ctaHref: string;
  };
}) {
  return (
    <div className="rounded-[12px] border border-white/60 bg-white/80 p-4 md:p-6 shadow-sm">
      <div className="flex items-start gap-3">
        <Target className="h-6 w-6 text-[#335dd3]" />
        <div>
          <p className="text-lg font-semibold text-slate-900">{target.title}</p>
          <p className="text-sm text-slate-600">{target.subtitle}</p>
        </div>
      </div>
      <div className="my-4 h-px bg-slate-200/80" />
      <div className="flex flex-wrap items-center gap-6">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#e4e7fb] text-[#335dd3]">
          <Sparkles className="h-10 w-10" />
        </div>
        <div className="space-y-3">
          <div className="space-y-1">
            <p className="text-sm text-slate-500">{target.practiceLabel}</p>
            <p className="text-xl font-semibold text-[#284bad]">
              {target.practiceTitle}
            </p>
          </div>
          <div className="space-y-1 text-sm text-slate-600">
            <p className="font-medium">{target.nextLabel}</p>
            <p>{target.nextValue}</p>
          </div>
        </div>
      </div>
      <div className="my-4 h-px bg-slate-200/80" />
      <Button as={Link} color="primary" href={target.ctaHref}>
        {target.ctaLabel}
        <ArrowRight aria-hidden className="ml-2 h-4 w-4" />
      </Button>
    </div>
  );
}

function RankCard({ level }: { level: number }) {
  return (
    <div className="relative flex items-center justify-between overflow-hidden rounded-[16px] border border-blue-100 bg-white/60 p-4 shadow-sm">
      <div className="absolute -top-[73px] left-1/2 h-[130px] w-[130px] -translate-x-1/2 scale-y-[-1] rounded-full bg-white/30 blur-2xl" />
      <div className="relative flex flex-col gap-[10px] w-[249px]">
        <p className="text-xl font-semibold leading-7 tracking-[-0.4px] text-slate-800">
          You&apos;re Doing Great!
        </p>
        <p className="text-sm leading-5 text-slate-600">
          Your Learning Star Level
        </p>
      </div>
      <div className="relative shrink-0 h-[100px] w-[100px]">
        <TrophyIcon className="h-full w-full" />
        <span className="absolute inset-0 flex items-center justify-center text-xl font-bold text-[#335dd3]">
          {String(Math.min(level, 99)).padStart(2, "0")}
        </span>
      </div>
    </div>
  );
}

function StreakCard({
  streak,
}: {
  streak: {
    days: number;
    week: Array<{ label: string; active: boolean; isToday: boolean }>;
  };
}) {
  return (
    <div className="rounded-[12px] bg-white/80 p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-lg font-semibold text-slate-900">
              {streak.days} day streak
            </p>
            <Info className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-sm text-slate-600">
            Practice daily to keep your streak alive
          </p>
        </div>
        <Zap className="h-6 w-6 text-amber-400" />
      </div>
      <div className="my-4 h-px bg-slate-200/80" />
      <div className="flex items-center justify-between">
        {streak.week.map((day, index) => (
          <div
            key={index}
            className={cn(
              "flex flex-col items-center gap-1 rounded-md px-2 py-1",
              day.isToday && "bg-[#e4e7fb]",
            )}
          >
            <div
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-full",
                day.active
                  ? "bg-[#335dd3] text-white"
                  : "border border-slate-200 text-slate-300",
              )}
            >
              {day.active ? <Check className="h-3.5 w-3.5" /> : null}
            </div>
            <span className="text-xs font-medium text-slate-600">
              {day.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ConfidenceCard({
  score,
  breakdown,
}: {
  score: number;
  breakdown: Array<{ label: string; value: number }>;
}) {
  return (
    <div className="rounded-[12px] border border-white bg-white/60 p-5 shadow-sm">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <p className="text-xl font-semibold leading-7 tracking-[-0.4px] text-slate-900">
            Confidence Meter
          </p>
          <Info className="h-5 w-5 text-slate-500" />
        </div>
        <p className="text-base leading-6 text-slate-600">
          This number shows your average confidence across all your practice
        </p>
      </div>
      <div className="my-5 h-px bg-slate-200/80" />

      <div className="flex items-center justify-center">
        <ConfidenceGauge value={score} />
      </div>

      <div className="my-5 h-px bg-slate-200/80" />
      <div className="space-y-4">
        {breakdown.map((item) => (
          <div
            key={item.label}
            className="flex h-5 items-center justify-between gap-3"
          >
            <p className="text-sm font-semibold leading-5 text-[#284bad]">
              {item.label}
            </p>
            <div className="flex items-center gap-2">
              <div className="h-2 w-[115px] rounded-full bg-[#e4e7fb]">
                <div
                  className="h-2 rounded-full bg-[#284bad]"
                  style={{ width: `${clampScore(item.value)}%` }}
                />
              </div>
              <span className="text-sm leading-5 text-slate-900">
                {clampScore(item.value)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function WorkReadinessCard({
  readiness,
}: {
  readiness: {
    statusLabel: string;
    items: Array<{ label: string; state: "completed" | "pending" | "locked" }>;
  };
}) {
  return (
    <div className="rounded-[12px] border border-white/60 bg-white/80 p-4 md:p-6 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-lg font-semibold text-slate-900">
              Work Readiness Status
            </p>
            <Info className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-sm text-slate-600">
            You&apos;re building important skills step by step.
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-500">Status</p>
          <span className="inline-flex items-center rounded-lg bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            {readiness.statusLabel}
          </span>
        </div>
      </div>
      <div className="my-4 h-px bg-slate-200/80" />
      <div className="space-y-3">
        {readiness.items.map((item) => (
          <ReadinessRow key={item.label} item={item} />
        ))}
      </div>
      <div className="my-4 h-px bg-slate-200/80" />
      <Button as={Link} color="primary" href="/interview/new">
        Start Practicing
        <ArrowRight aria-hidden className="ml-2 h-4 w-4" />
      </Button>
    </div>
  );
}

function ReadinessRow({
  item,
}: {
  item: { label: string; state: "completed" | "pending" | "locked" };
}) {
  const stateStyles = {
    completed: {
      icon: CheckCircle2,
      badge: "bg-emerald-50 text-emerald-700",
    },
    pending: {
      icon: Clock,
      badge: "bg-amber-50 text-amber-700",
    },
    locked: {
      icon: Lock,
      badge: "bg-slate-100 text-slate-500",
    },
  } as const;
  const Icon = stateStyles[item.state].icon;

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-[#335dd3]" />
        <p className="text-sm font-medium text-slate-700">{item.label}</p>
      </div>
      <span
        className={cn(
          "rounded-lg px-2 py-1 text-xs font-semibold",
          stateStyles[item.state].badge,
        )}
      >
        {item.state === "completed"
          ? "Completed"
          : item.state === "pending"
            ? "Pending"
            : "Locked"}
      </span>
    </div>
  );
}

function OverallScoreTrendCard({ trendData }: { trendData: TrendPoint[] }) {
  return (
    <div className="rounded-[16px] border-2 border-white/60 bg-white/80 p-4 md:p-6 shadow-sm">
      <div className="space-y-1">
        <p className="text-lg font-semibold text-slate-900">
          Overall Score Trendline
        </p>
        <p className="text-sm text-slate-600">
          Combined performance trend across all modules
        </p>
      </div>
      <div className="my-4 h-px bg-slate-200/80" />
      <div className="h-[140px] md:h-[180px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={trendData}
            margin={{ top: 8, right: 4, left: 4, bottom: 2 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(148,163,184,0.2)"
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: "#64748b" }}
            />
            <YAxis
              domain={[0, 100]}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: "#64748b" }}
              width={28}
            />
            <Tooltip
              formatter={(value: number) => [`${value}/100`, "Score"]}
              contentStyle={{
                backgroundColor: "#ffffff",
                border: "1px solid rgba(148,163,184,0.3)",
                borderRadius: "0.75rem",
                boxShadow: "0 10px 30px rgba(15,23,42,0.08)",
                padding: "0.4rem 0.55rem",
              }}
              labelStyle={{ color: "#64748b", fontSize: 11 }}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke="#335dd3"
              strokeWidth={2.5}
              dot={{ r: 4, fill: "#335dd3" }}
              activeDot={{ r: 5, fill: "#335dd3" }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function _AIInterviewAnalyticsCard({
  trendData,
  metricData,
  totalSessions,
}: {
  trendData: TrendPoint[];
  metricData: TrendPoint[];
  totalSessions: number;
}) {
  if (!trendData.length && !metricData.length) {
    return (
      <AnalyticsEmptyCard
        title="AI Interview"
        description="Practice sessions and rubric insight analytics"
        value={totalSessions.toString().padStart(2, "0")}
        valueLabel="Scored Sessions"
        buttonHref="/interview/new"
        buttonLabel="Practice Again"
      />
    );
  }

  return (
    <div className="rounded-[12px] border border-white/60 bg-white/80 p-4 md:p-6 shadow-sm">
      <div className="space-y-1">
        <p className="text-lg font-semibold text-slate-900">AI Interview</p>
        <p className="text-sm text-slate-600">
          Overall trendline + score rubric averages
        </p>
      </div>
      <div className="my-4 h-px bg-slate-200/80" />
      <div className="space-y-4">
        <AnalyticsChartPanel title="Overall Score Trendline">
          {trendData.length ? (
            <ScoreTrendChart data={trendData} />
          ) : (
            <InlineGraphPlaceholder message="Start interviews to unlock trendline analytics." />
          )}
        </AnalyticsChartPanel>
        <AnalyticsChartPanel title="Rubric Averages">
          {metricData.length ? (
            <MetricBarChart data={metricData} />
          ) : (
            <InlineGraphPlaceholder message="Complete scored interviews to unlock rubric averages." />
          )}
        </AnalyticsChartPanel>
      </div>
      <div className="my-4 h-px bg-slate-200/80" />
      <Button as={Link} color="secondary" display="block" href="/interview/new">
        Practice Again
        <ArrowRight aria-hidden className="ml-2 h-4 w-4" />
      </Button>
    </div>
  );
}

function _SimulationAnalyticsCard({
  trendData,
  metricData,
  totalCalls,
}: {
  trendData: TrendPoint[];
  metricData: TrendPoint[];
  totalCalls: number;
}) {
  if (!trendData.length && !metricData.length) {
    return (
      <AnalyticsEmptyCard
        title="Simulation Call rubrics"
        description="Aggregated rubric dimensions from call scenes"
        value={totalCalls.toString().padStart(2, "0")}
        valueLabel="Lifetime Scored Calls"
        buttonHref="/simulations/new"
        buttonLabel="Practice Again"
      />
    );
  }

  return (
    <div className="rounded-[12px] border border-white/60 bg-white/80 p-4 md:p-6 shadow-sm">
      <div className="space-y-1">
        <p className="text-lg font-semibold text-slate-900">
          Simulation Call rubrics
        </p>
        <p className="text-sm text-slate-600">
          Overall trendline + interaction rubric analytics
        </p>
      </div>
      <div className="my-4 h-px bg-slate-200/80" />
      <div className="space-y-4">
        <AnalyticsChartPanel title="Overall Score Trendline">
          {trendData.length ? (
            <ScoreTrendChart data={trendData} />
          ) : (
            <InlineGraphPlaceholder message="Run scored simulations to unlock trendline analytics." />
          )}
        </AnalyticsChartPanel>
        <AnalyticsChartPanel title="Top Call Rubrics">
          {metricData.length ? (
            <MetricBarChart data={metricData} />
          ) : (
            <InlineGraphPlaceholder message="Finish interaction scenes to unlock rubric analytics." />
          )}
        </AnalyticsChartPanel>
      </div>
      <div className="my-4 h-px bg-slate-200/80" />
      <Button as={Link} color="secondary" display="block" href="/simulations/new">
        Practice Again
        <ArrowRight aria-hidden className="ml-2 h-4 w-4" />
      </Button>
    </div>
  );
}

function AnalyticsChartPanel({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[10px] border border-slate-200/70 bg-white/90 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </p>
      <div className="mt-2 h-[140px]">{children}</div>
    </div>
  );
}

function ScoreTrendChart({ data }: { data: TrendPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart
        data={data}
        margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
        <XAxis
          dataKey="label"
          tick={{ fill: "#64748b", fontSize: 10 }}
          axisLine={false}
          tickLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          domain={[0, 100]}
          tick={{ fill: "#64748b", fontSize: 10 }}
          axisLine={false}
          tickLine={false}
          width={28}
        />
        <Tooltip
          formatter={(value: number) => [`${value}/100`, "Score"]}
          contentStyle={{
            backgroundColor: "#ffffff",
            border: "1px solid rgba(148,163,184,0.3)",
            borderRadius: "0.75rem",
            boxShadow: "0 10px 30px rgba(15,23,42,0.08)",
            padding: "0.5rem 0.65rem",
          }}
        />
        <Line
          type="monotone"
          dataKey="value"
          stroke="#335dd3"
          strokeWidth={2.5}
          dot={{ r: 2, fill: "#335dd3" }}
          activeDot={{ r: 4, strokeWidth: 2, stroke: "#335dd3" }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

function MetricBarChart({ data }: { data: TrendPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
        <XAxis
          dataKey="label"
          tick={{ fill: "#64748b", fontSize: 10 }}
          axisLine={false}
          tickLine={false}
          interval={0}
          angle={-12}
          textAnchor="end"
          height={36}
        />
        <YAxis
          domain={[0, 100]}
          tick={{ fill: "#64748b", fontSize: 10 }}
          axisLine={false}
          tickLine={false}
          width={28}
        />
        <Tooltip
          formatter={(value: number) => [`${value}/100`, "Average"]}
          contentStyle={{
            backgroundColor: "#ffffff",
            border: "1px solid rgba(148,163,184,0.3)",
            borderRadius: "0.75rem",
            boxShadow: "0 10px 30px rgba(15,23,42,0.08)",
            padding: "0.5rem 0.65rem",
          }}
        />
        <Bar dataKey="value" fill="#335dd3" radius={[6, 6, 2, 2]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function InlineGraphPlaceholder({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-[10px] border border-dashed border-slate-200 bg-slate-50 px-3 text-center text-xs text-slate-500">
      {message}
    </div>
  );
}

function AnalyticsEmptyCard({
  title,
  description,
  value,
  valueLabel,
  buttonHref,
  buttonLabel,
}: {
  title: string;
  description: string;
  value: string;
  valueLabel: string;
  buttonHref: string;
  buttonLabel: string;
}) {
  return (
    <div className="rounded-[12px] border border-white bg-white/60 p-5 shadow-sm">
      <div className="space-y-2">
        <p className="text-xl font-semibold leading-7 tracking-[-0.4px] text-slate-900">
          {title}
        </p>
        <p className="text-sm leading-5 text-slate-600">{description}</p>
      </div>
      <div className="my-4 h-px bg-slate-200/80" />

      <div className="flex flex-col items-center gap-3">
        <div className="flex items-center justify-center rounded-[48px] bg-linear-to-b from-[#e4e7fb] to-[#aeb8f5] p-4">
          <p className="text-[32px] font-semibold leading-10 tracking-[-0.64px] text-[#0e2053]">
            {value}
          </p>
        </div>
        <p className="text-lg font-medium leading-[26px] text-center text-slate-700">
          {valueLabel}
        </p>
      </div>

      <div className="my-4 h-px bg-slate-200/80" />
      <Button as={Link} color="secondary" display="block" href={buttonHref}>
        {buttonLabel}
        <ArrowRight aria-hidden className="ml-2 h-5 w-5" />
      </Button>
    </div>
  );
}

function RecentActivityCard({
  activities,
  className,
}: {
  activities: ActivityItem[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-[16px] border-2 border-white/60 bg-white/80 p-4 md:p-6 shadow-sm",
        className,
      )}
    >
      <div className="space-y-1">
        <p className="text-lg font-semibold text-slate-900">Recent Activity</p>
        <p className="text-sm text-slate-600">
          Cross-product log sourced directly from Prisma.
        </p>
      </div>
      <div className="my-4 h-px bg-slate-200/80" />
      {activities.length === 0 ? (
        <p className="text-sm text-slate-500">
          Ship a CV, speech, simulation run, or AI interview to see real-time
          activity here.
        </p>
      ) : (
        <div className="divide-y divide-slate-200">
          {activities.slice(0, 6).map((activity) => (
            <div
              key={activity.id}
              className="flex items-center justify-between py-3"
            >
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-900">
                  {activity.title}
                </p>
                <p className="text-xs text-slate-500">{activity.description}</p>
              </div>
              <div className="text-right text-xs text-slate-500">
                <p>{formatActivityTimestamp(activity.timestamp)}</p>
                {activity.status && (
                  <span className="mt-1 inline-flex items-center rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-600">
                    {activity.status}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ModuleTrendsCard({
  trends,
  className,
}: {
  trends: Array<{
    key: ActivityItem["type"];
    label: string;
    href: string;
    data: TrendPoint[];
  }>;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-[16px] border-2 border-white/60 bg-white/80 p-4 md:p-6 shadow-sm",
        className,
      )}
    >
      <div className="space-y-1">
        <p className="text-lg font-semibold text-slate-900">
          Module Score Trends
        </p>
        <p className="text-sm text-slate-600">
          Live trend snapshots for each module.
        </p>
      </div>
      <div className="my-4 h-px bg-slate-200/80" />
      <div className="flex flex-1 flex-col gap-3">
        {trends.map((trend) => (
          <ModuleTrendTile key={trend.key} trend={trend} />
        ))}
      </div>
    </div>
  );
}

function ModuleTrendTile({
  trend,
}: {
  trend: {
    key: ActivityItem["type"];
    label: string;
    href: string;
    data: TrendPoint[];
  };
}) {
  const tip = MODULE_TIP_TEXT[trend.key];

  if (!trend.data.length) {
    return (
      <div className="rounded-[12px] border border-slate-200/80 bg-slate-50/80 p-4">
        <p className="text-sm font-semibold text-slate-900">{trend.label}</p>
        <div className="my-2 h-px bg-slate-200/80" />
        <p className="text-xs font-semibold text-[#284bad]">{tip.title}</p>
        <p className="mt-1 text-xs leading-5 text-slate-600">{tip.body}</p>
        <Link
          href={trend.href}
          className="mt-2 inline-block text-xs font-semibold text-[#335dd3] hover:underline"
        >
          Start now
        </Link>
      </div>
    );
  }

  const latest = trend.data[trend.data.length - 1]?.value ?? 0;

  return (
    <div className="rounded-[12px] border border-slate-200/80 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">{trend.label}</p>
        <span className="text-xs font-semibold text-[#335dd3]">
          {latest}/100
        </span>
      </div>
      <div className="mt-3 h-[120px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={trend.data}
            margin={{ top: 8, right: 8, left: -10, bottom: 4 }}
          >
            <XAxis
              dataKey="label"
              tick={{ fill: "#64748b", fontSize: 9 }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={[0, 100]}
              tick={{ fill: "#64748b", fontSize: 9 }}
              axisLine={false}
              tickLine={false}
              width={24}
            />
            <Tooltip
              formatter={(value: number) => [`${value}/100`, "Score"]}
              contentStyle={{
                backgroundColor: "#ffffff",
                border: "1px solid rgba(148,163,184,0.3)",
                borderRadius: "0.75rem",
                boxShadow: "0 10px 30px rgba(15,23,42,0.08)",
                padding: "0.4rem 0.55rem",
              }}
              labelStyle={{ color: "#64748b", fontSize: 11 }}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke="#335dd3"
              strokeWidth={2.2}
              dot={false}
              activeDot={{ r: 3, fill: "#335dd3" }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function ConfidenceGauge({ value }: { value: number }) {
  const clamped = clampScore(value);

  const centerX = 160;
  const centerY = 150;
  const outerRadius = 120;
  const innerRadius = 90;

  const segmentColors = ["#e8252a", "#ef6b6b", "#eab308", "#4ad078", "#16a34a"];

  const needleAngle = 180 - (clamped / 100) * 180;
  const needleTip = polarToCartesian(centerX, centerY, 72, needleAngle);
  const needleLeft = polarToCartesian(
    needleTip.x,
    needleTip.y,
    7,
    needleAngle + 148,
  );
  const needleRight = polarToCartesian(
    needleTip.x,
    needleTip.y,
    7,
    needleAngle - 148,
  );

  return (
    <div className="relative w-full max-w-[380px]">
      <svg viewBox="0 0 320 200" className="w-full">
        {segmentColors.map((color, index) => {
          const startAngle = 180 - index * 36 + 2;
          const endAngle = 180 - (index + 1) * 36 - 2;

          return (
            <path
              key={color}
              d={describeRingSegment(
                centerX,
                centerY,
                outerRadius,
                innerRadius,
                startAngle,
                endAngle,
              )}
              fill={color}
            />
          );
        })}

        <text
          x={centerX}
          y={86}
          textAnchor="middle"
          fontSize="24"
          fontWeight="600"
          fill="#335dd3"
        >
          {clamped}
        </text>
        <text
          x={centerX}
          y={108}
          textAnchor="middle"
          fontSize="14"
          fill="#64748b"
        >
          Score
        </text>

        <line
          x1={centerX}
          y1={centerY}
          x2={needleTip.x}
          y2={needleTip.y}
          stroke="#3b4a5f"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <polygon
          points={`${needleTip.x},${needleTip.y} ${needleLeft.x},${needleLeft.y} ${needleRight.x},${needleRight.y}`}
          fill="#3b4a5f"
        />
        <circle
          cx={centerX}
          cy={centerY}
          r="16"
          fill="white"
          stroke="#3b4a5f"
          strokeWidth="4"
        />
        <circle cx={centerX} cy={centerY} r="7" fill="#3b4a5f" />
      </svg>
      <p className="absolute bottom-1 left-0 text-sm text-slate-500">
        Not Confident
      </p>
      <p className="absolute bottom-1 right-0 text-sm text-slate-500">
        Very Confident
      </p>
    </div>
  );
}

function buildTodayTarget({ activities }: { activities: ActivityItem[] }) {
  const relevant = activities.filter((activity) =>
    ["cv", "speech", "simulation", "interview"].includes(activity.type),
  );

  const latestActivity = relevant
    .slice()
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    )[0];

  const latestDayKey = latestActivity
    ? getDayKey(latestActivity.timestamp)
    : null;

  const modulesDoneOnLastDay = new Set<TodayTargetModule>();

  if (latestDayKey) {
    relevant.forEach((activity) => {
      if (getDayKey(activity.timestamp) !== latestDayKey) return;
      if (activity.type === "simulation")
        modulesDoneOnLastDay.add("simulation");
      if (activity.type === "interview") modulesDoneOnLastDay.add("interview");
      if (activity.type === "speech") modulesDoneOnLastDay.add("speech");
      if (activity.type === "cv") modulesDoneOnLastDay.add("cv");
    });
  }

  const selectedModule =
    TODAY_TARGET_PRIORITY.find((module) => !modulesDoneOnLastDay.has(module)) ??
    TODAY_TARGET_PRIORITY[0];

  const selectedIndex = TODAY_TARGET_PRIORITY.indexOf(selectedModule);
  const nextModule =
    TODAY_TARGET_PRIORITY[(selectedIndex + 1) % TODAY_TARGET_PRIORITY.length];

  const selected = TODAY_TARGET_META[selectedModule];
  const next = TODAY_TARGET_META[nextModule];

  const subtitle = latestActivity
    ? `Based on your ${formatDayLabel(latestActivity.timestamp)} activity, keep momentum with your next module.`
    : "No activity logged yet. Start with your highest-priority module today.";

  return {
    title: "Today's Target",
    subtitle,
    practiceLabel: "Practice",
    practiceTitle: selected.practiceTitle,
    nextLabel: "Next Recommendation",
    nextValue: next.practiceTitle,
    ctaLabel: selected.ctaLabel,
    ctaHref: selected.href,
  };
}

function buildStreak(activities: ActivityItem[]) {
  const today = new Date();
  const activityDays = new Set(
    activities.map((activity) => new Date(activity.timestamp).toDateString()),
  );

  let streak = 0;
  for (let i = 0; i < 30; i += 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);
    if (activityDays.has(date.toDateString())) {
      streak += 1;
    } else {
      break;
    }
  }

  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    const label = new Intl.DateTimeFormat("en", { weekday: "short" }).format(
      date,
    );
    return {
      label,
      active: activityDays.has(date.toDateString()),
      isToday: date.toDateString() === today.toDateString(),
    };
  });

  return { days: streak || 0, week };
}

function buildWorkReadiness({
  stats,
  speech,
  simulations,
  interview,
}: {
  stats: OverviewSectionProps["stats"];
  speech: OverviewSectionProps["speech"];
  simulations: OverviewSectionProps["simulations"];
  interview: OverviewSectionProps["interview"];
}) {
  const items: Array<{
    label: string;
    state: "completed" | "pending" | "locked";
  }> = [
    {
      label: "Initial Resume Prepared",
      state: stats.cvAnalyses > 0 ? "completed" : "pending",
    },
    {
      label: "First Interview Completed",
      state: interview.stats.totalSessions > 0 ? "completed" : "pending",
    },
    {
      label: "Workplace Communication",
      state: speech.stats.totalSessions > 0 ? "completed" : "pending",
    },
    {
      label: "Work based learning",
      state: simulations.stats.totalRuns > 0 ? "completed" : "locked",
    },
  ];

  const completedCount = items.filter(
    (item) => item.state === "completed",
  ).length;
  const statusLabel = completedCount >= 3 ? "On Track" : "Developing";

  return { statusLabel, items };
}

function formatActivityTimestamp(timestamp: string) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatDayLabel(timestamp: string) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return "recent";
  }
  return new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

function getDayKey(timestamp: string) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function clampScore(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleInDegrees: number,
) {
  const angleInRadians = (angleInDegrees * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(angleInRadians),
    y: cy - radius * Math.sin(angleInRadians),
  };
}

function describeRingSegment(
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  startAngle: number,
  endAngle: number,
) {
  const outerStart = polarToCartesian(cx, cy, outerRadius, startAngle);
  const outerEnd = polarToCartesian(cx, cy, outerRadius, endAngle);
  const innerStart = polarToCartesian(cx, cy, innerRadius, startAngle);
  const innerEnd = polarToCartesian(cx, cy, innerRadius, endAngle);

  const largeArcFlag = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;

  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArcFlag} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArcFlag} 0 ${innerStart.x} ${innerStart.y}`,
    "Z",
  ].join(" ");
}
