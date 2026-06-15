"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Download,
  FileText,
  Flame,
  Maximize2,
  Mic,
  Play,
  Sparkles,
  Target,
} from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ScoreTrendline } from "@/components/dashboard/ScoreTrendline";
import { SectionPerformanceRadar } from "@/components/charts";
import { IssueTypeDistributionChart } from "@/components/charts/IssueTypeDistributionChart";
import { PriorityDistributionChart } from "@/components/charts/PriorityDistributionChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/speech/utils";
import { useSpeechAnalysis } from "@/hooks/useSpeechAnalysis";
import { Progress } from "@/components/ui/progress";
import {
  buildSpeechOverviewInsights,
  type SpeechOverviewInsights,
  type SpeechMetricTrendPoint,
} from "@/lib/speech/history-insights";
import type { HistoryEntry } from "@/types/speech-analysis";

interface SpeechOverviewClientProps {
  insights?: SpeechOverviewInsights;
  history?: HistoryEntry[];
  stats?: {
    totalSessions: number;
    averageScore: number;
    totalDuration: number;
    bestScore: number;
    improvement: number;
    chartData: Array<{ date: string; score: number; duration: number }>;
  };
  performanceAreas?: {
    pace: { status: "good" | "needs-work" | "poor"; average: number };
    clarity: { status: "good" | "needs-work" | "poor"; average: number };
    confidence: { status: "good" | "needs-work" | "poor"; average: number };
    consistency: { status: "good" | "needs-work" | "poor"; variance: number };
  };
  activeSessionId?: string | null;
  activeSessionCompleted?: boolean;
}

const SERIES_COLORS = [
  "#0f766e",
  "#14b8a6",
  "#0ea5e9",
  "#f59e0b",
  "#8b5cf6",
  "#ef4444",
];

const SEVERITY_BADGE: Record<
  SpeechOverviewInsights["coaching"]["queue"][number]["severity"],
  string
> = {
  high: "bg-red-100 text-red-700 border-red-200",
  medium: "bg-amber-100 text-amber-700 border-amber-200",
  low: "bg-emerald-100 text-emerald-700 border-emerald-200",
};

// ─── Streaming Progress ──────────────────────────────────────────────

function SpeechAnalysisStreamProgress({
  sessionId,
  onComplete,
}: {
  sessionId: string;
  onComplete: () => void;
}) {
  const { data, error, connected } = useSpeechAnalysis(sessionId);
  const hasCalledComplete = useRef(false);

  const streamState = data as
    | (Record<string, unknown> & {
        event_type?: string;
        analysis_ready?: boolean;
        stage?: string;
        message?: string;
        progress?: number;
        completed_sections?: string[];
        total_sections?: number;
      })
    | null;

  const eventType = streamState?.event_type;
  const progressValue = Math.max(0, Math.min(100, Math.round((streamState?.progress as number) ?? 0)));
  const stage = (streamState?.stage as string) ?? "initializing";
  const completedSections = streamState?.completed_sections ?? [];
  const totalSections = streamState?.total_sections as number | undefined;

  useEffect(() => {
    if (eventType === "final_result" && !hasCalledComplete.current) {
      hasCalledComplete.current = true;
      onComplete();
    }
  }, [eventType, onComplete]);

  if (error) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold text-slate-900">Analysis Error</p>
        <p className="mt-2 text-sm text-slate-600">{error}</p>
        <Link
          href="/speech/coach"
          className="mt-4 inline-block rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-slate-900"
        >
          Try again
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
      <p className="text-sm font-semibold text-slate-900">Analyzing Your Speech</p>
      <p className="text-sm text-slate-600">Real-time analysis progress</p>

      <div className="mt-4 space-y-4">
        {/* Connection indicator */}
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <span className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-500" : "bg-amber-500 animate-pulse"}`} />
          {connected ? "Streaming in real time" : "Connecting to the live stream"}
        </div>

        {/* Stage + progress */}
        <div>
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-slate-900 capitalize">{(stage || "preparing").replace(/_/g, " ")}</span>
            <span className="text-xs font-bold text-slate-700">{progressValue}%</span>
          </div>
          <Progress value={progressValue} className="mt-2 h-2 rounded-full" />
        </div>

        {/* Completed sections */}
        {completedSections.length > 0 && (
          <p className="text-xs text-slate-500">
            {completedSections.length} of {totalSections ?? completedSections.length} sections analysed
          </p>
        )}

      </div>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────

export function SpeechOverviewClient({
  insights,
  history,
  stats,
  performanceAreas,
  activeSessionId,
  activeSessionCompleted,
}: SpeechOverviewClientProps) {
  const router = useRouter();

  const isStreaming =
    activeSessionId && !activeSessionCompleted;

  const handleStreamComplete = useCallback(() => {
    router.refresh();
  }, [router]);

  const analyticsTriggerRef = useRef<HTMLButtonElement>(null);

  const scrollToAnalyticsTrigger = useCallback(() => {
    if (!analyticsTriggerRef.current) return;
    let parent = analyticsTriggerRef.current.parentElement;
    while (parent) {
      const { overflowY } = getComputedStyle(parent);
      if ((overflowY === "auto" || overflowY === "scroll") && parent.scrollTop > 0) {
        parent.scrollTo({ top: 0, behavior: "smooth" });
        break;
      }
      parent = parent.parentElement;
    }
  }, []);

  const handleExportPdf = useCallback(() => {
    if (typeof window === "undefined") return;
    window.print();
  }, []);

  const resolvedInsights = useMemo(() => {
    if (insights) return insights;
    if (!history || !stats || !performanceAreas) return null;
    return buildSpeechOverviewInsights({
      history,
      stats,
      performanceAreas,
    });
  }, [history, insights, performanceAreas, stats]);

  // Streaming mode: show progress instead of dashboard cards
  if (isStreaming && activeSessionId) {
    return (
      <div className="space-y-6">
        <SpeechAnalysisStreamProgress
          sessionId={activeSessionId}
          onComplete={handleStreamComplete}
        />
      </div>
    );
  }

  if (!resolvedInsights) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm">
        Speech overview insights are unavailable for this view.
      </div>
    );
  }

  const { headline, trend, dimensions, diagnostics, coaching, recentSessions } =
    resolvedInsights;

  const momentumLabel =
    headline.scoreDelta === 0
      ? "Stable"
      : `${headline.scoreDelta > 0 ? "+" : ""}${headline.scoreDelta}`;

  const durationTiles = buildDurationTiles(recentSessions);

  return (
    <div className="space-y-6" data-speech-overview-print="root">
      <style jsx global>{`
        @media print {
          @page {
            size: A4;
            margin: 0.5in;
          }
          html,
          body {
            background: #fff !important;
          }
          aside,
          nav,
          header[role="banner"],
          [data-tour="speech-overview"] > div:first-child {
            display: none !important;
          }
          [data-speech-overview-print="root"] a,
          [data-speech-overview-print="root"] button {
            display: none !important;
          }
          [data-speech-overview-print="root"] {
            color-adjust: exact !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          [data-speech-overview-print="root"] section,
          [data-speech-overview-print="root"] header,
          [data-speech-overview-print="root"] > div > div {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      <SpeechScoreHero
        headline={headline}
        momentumLabel={momentumLabel}
        onExportPdf={handleExportPdf}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          accent="blue"
          label="Latest score"
          value={`${headline.latestScore}`}
          unit="/100"
          delta={
            headline.scoreDelta === 0
              ? "stable"
              : `${headline.scoreDelta > 0 ? "▲" : "▼"} ${Math.abs(headline.scoreDelta)} vs prior`
          }
          deltaTone={
            headline.scoreDelta > 0
              ? "up"
              : headline.scoreDelta < 0
                ? "down"
                : "flat"
          }
        />
        <KpiCard
          accent="violet"
          label="Average"
          value={`${headline.averageScore}`}
          unit="/100"
          delta={`across ${headline.totalRuns} ${headline.totalRuns === 1 ? "run" : "runs"}`}
          deltaTone="flat"
        />
        <KpiCard
          accent="mint"
          label="Best score"
          value={`${headline.bestScore}`}
          unit="/100"
          delta="peak performance"
          deltaTone="up"
        />
        <KpiCard
          accent="amber"
          label="Streak"
          value={`${headline.streakDays}`}
          unit={headline.streakDays === 1 ? " day" : " days"}
          delta={headline.streakDays > 0 ? "keep going" : "start today"}
          deltaTone={headline.streakDays > 0 ? "up" : "flat"}
        />
        <KpiCard
          accent="rose"
          label="Practice time"
          value={formatMinutes(headline.totalPracticeMinutes)}
          delta="across all runs"
          deltaTone="flat"
        />
      </div>

      <Dialog onOpenChange={(open) => { if (open) scrollToAnalyticsTrigger(); }}>
        <DialogTrigger asChild>
          <button
            ref={analyticsTriggerRef}
            type="button"
            className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-4 text-left transition-colors hover:bg-slate-100/70"
          >
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Show detailed analytics
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Trendline, dimension radar, coaching queue, delivery diagnostics,
                and practice cadence.
              </p>
            </div>
            <Maximize2 className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:scale-110" />
          </button>
        </DialogTrigger>
        <DialogContent className="flex max-w-6xl max-h-[90vh] flex-col">
          <DialogHeader className="shrink-0">
            <DialogTitle>Detailed Analytics</DialogTitle>
            <DialogDescription>
              Score trendline, dimension radar, coaching queue, delivery diagnostics,
              signal mix, and practice cadence.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto pr-1">

      <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="h-6 w-1.5 rounded-full bg-blue-700" aria-hidden />
          <p className="text-base font-bold text-slate-900">Main score trendline</p>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Score movement across your most recent completed runs.
        </p>
        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3">
          {trend.scoreSeries.length ? (
            <ScoreTrendline data={trend.scoreSeries} />
          ) : (
            <ChartEmptyState message="No scored sessions available yet." />
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
          <p className="text-lg font-semibold text-slate-900">Dimension health</p>
          <p className="text-sm text-slate-600">
            Pace, clarity, confidence, consistency, and professionalism balance.
          </p>
          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
            {dimensions.scores.length ? (
              <SectionPerformanceRadar
                data={dimensions.scores}
                height={320}
                showComparison
              />
            ) : (
              <ChartEmptyState message="Dimension scores appear after completed analyses." />
            )}
          </div>
        </div>

        <div className="space-y-4">
          <InsightPanel
            title="Momentum wins"
            icon={<Sparkles className="h-4 w-4 text-teal-600" />}
            items={
              coaching.wins.length
                ? coaching.wins
                : ["Complete additional runs to reveal winning trends."]
            }
          />
          <InsightPanel
            title="Next focus"
            tone="highlight"
            icon={<Target className="h-4 w-4 text-amber-600" />}
            items={
              coaching.focus.length
                ? coaching.focus
                : ["No weak zones detected yet. Keep practicing for richer guidance."]
            }
          />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-6 w-1.5 rounded-full bg-blue-700" aria-hidden />
              <p className="text-base font-bold text-slate-900">Coaching queue</p>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Ranked actions from recent high and medium priority speech issues.
            </p>
          </div>
          <Button
            asChild
            className="rounded-lg bg-linear-to-t from-[#0f766e] to-[#14b8a6] text-white"
          >
            <Link href="/speech/coach" className="gap-2">
              <Mic className="h-4 w-4" />
              Practice Now
            </Link>
          </Button>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)]">
          <div className="space-y-3">
            {coaching.queue.length ? (
              coaching.queue.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <Badge
                      variant="outline"
                      className={cn("capitalize", SEVERITY_BADGE[item.severity])}
                    >
                      {item.severity}
                    </Badge>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">{item.fix}</p>
                  {item.drill ? (
                    <p className="mt-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-700">
                      Drill: {item.drill}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button asChild size="sm" variant="outline" className="rounded-lg">
                      <Link href={`/speech/${item.sessionId}`}>
                        Open session
                        <ArrowUpRight className="ml-2 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <ChartEmptyState message="No active coaching queue right now." />
            )}
          </div>

          <div className="space-y-4">
            <InsightPanel
              title="Next 7-day plan"
              icon={<CheckCircle2 className="h-4 w-4 text-teal-600" />}
              items={
                coaching.nextActions.length
                  ? coaching.nextActions
                  : [
                      "Record one focused practice run.",
                      "Review one coaching issue and apply its fix.",
                      "Run a second attempt to compare score movement.",
                    ]
              }
            />
            <InsightPanel
              title="What improved recently"
              icon={<Flame className="h-4 w-4 text-emerald-600" />}
              items={
                coaching.wins.length
                  ? coaching.wins
                  : ["We will highlight improvements after additional runs."]
              }
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
        <p className="text-lg font-semibold text-slate-900">Delivery diagnostics</p>
        <p className="text-sm text-slate-600">
          Coaching metrics across delivery rhythm and voice stability.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <TrendCard title="Delivery trend">
            {diagnostics.metricTrend.length ? (
              <MetricTrendChart
                data={diagnostics.metricTrend}
                series={[
                  { key: "paceWpm", label: "Pace (WPM)" },
                  { key: "fillerRatePerMin", label: "Fillers / min" },
                  { key: "pauseCount", label: "Long pauses" },
                ]}
              />
            ) : (
              <ChartEmptyState message="No delivery metrics yet." />
            )}
          </TrendCard>
          <TrendCard title="Voice stability">
            {diagnostics.metricTrend.length ? (
              <MetricTrendChart
                data={diagnostics.metricTrend}
                series={[
                  { key: "pitchVariation", label: "Pitch variation" },
                  { key: "voicedRatio", label: "Voiced ratio %" },
                  { key: "hnrDb", label: "HNR dB" },
                  { key: "jitterLocal", label: "Jitter" },
                  { key: "shimmerLocal", label: "Shimmer" },
                ]}
              />
            ) : (
              <ChartEmptyState message="No voice stability metrics yet." />
            )}
          </TrendCard>
          <InsightPanel
            title="Target adherence"
            icon={<Target className="h-4 w-4 text-teal-600" />}
            items={
              diagnostics.targetAdherence.length
                ? diagnostics.targetAdherence.map((item) => {
                    const sign = item.delta > 0 ? "+" : "";
                    return `${item.metric}: ${item.actual} vs ${item.target} (${sign}${item.delta})`;
                  })
                : ["No target adherence data detected yet."]
            }
          />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
        <p className="text-lg font-semibold text-slate-900">Risk and signal mix</p>
        <p className="text-sm text-slate-600">
          Priority breakdown and recurring issue/strength patterns.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,0.72fr)_minmax(0,1.48fr)_minmax(0,0.8fr)]">
          <TrendCard title="Issue severity">
            {diagnostics.severityData.length ? (
              <PriorityDistributionChart
                data={diagnostics.severityData}
                height={260}
                horizontal
              />
            ) : (
              <ChartEmptyState message="No severity distribution available yet." />
            )}
          </TrendCard>
          <div className="grid gap-4 md:grid-cols-2">
            {diagnostics.issueGroups.length ? (
              diagnostics.issueGroups.map((group) => (
                <IssueMixGroupCard
                  key={group.key}
                  title={group.label}
                  description={group.description}
                  total={group.total}
                  data={group.items}
                />
              ))
            ) : (
              <div className="md:col-span-2">
                <ChartEmptyState message="No issue mix available yet." />
              </div>
            )}
          </div>
          <div className="space-y-4">
            <InsightPanel
              title="Top strengths"
              items={
                diagnostics.topStrengthModes.length
                  ? diagnostics.topStrengthModes
                      .slice(0, 4)
                      .map((item) => `${item.label} (${item.count})`)
                  : ["No strength modes detected yet."]
              }
            />
            <InsightPanel
              title="Top weaknesses"
              tone="highlight"
              items={
                diagnostics.topWeaknessModes.length
                  ? diagnostics.topWeaknessModes
                      .slice(0, 4)
                      .map((item) => `${item.label} (${item.count})`)
                  : ["No weakness modes detected yet."]
              }
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
        <p className="text-lg font-semibold text-slate-900">Practice cadence</p>
        <p className="text-sm text-slate-600">
          Session frequency and practice minutes across the last 12 weeks.
        </p>
        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3">
          {trend.cadenceSeries.length ? (
            <CadenceChart data={trend.cadenceSeries.slice(-84)} />
          ) : (
            <ChartEmptyState message="No cadence data yet." />
          )}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {durationTiles.map((tile) => (
            <MetricTile key={tile.label} label={tile.label} value={tile.value} compact />
          ))}
        </div>
      </div>

          </div>
        </DialogContent>
      </Dialog>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-lg font-semibold text-slate-900">Recent sessions</p>
              <p className="text-sm text-slate-600">
                Latest speech runs with scoring status and deep links.
              </p>
            </div>
            <Button
              asChild
              variant="outline"
              className="rounded-lg border-[#9ad9d3] bg-[#e6f7f5] text-slate-900"
            >
              <Link href="/speech/history">View full history</Link>
            </Button>
          </div>
          <div className="mt-4 space-y-3">
            {recentSessions.length ? (
              recentSessions.map((session) => (
                <div
                  key={`${session.sessionId}-${session.createdAt}`}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {new Date(session.createdAt).toLocaleString()}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{session.status}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-[#d7f3ef] px-2.5 py-1 text-xs font-semibold text-[#0f766e]">
                      {typeof session.score === "number"
                        ? `${session.score}/100`
                        : "Pending"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <Clock3 className="h-3.5 w-3.5" />
                      {session.duration > 0 ? formatDuration(session.duration) : "—"}
                    </span>
                    <Button asChild size="sm" variant="outline" className="rounded-lg">
                      <Link href={`/speech/${session.sessionId}`}>
                        Open
                        <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <ChartEmptyState message="Recent sessions will appear here once runs complete." />
            )}
          </div>
        </div>
    </div>
  );
}

function MetricTile({
  label,
  value,
  compact = false,
}: {
  label: string;
  value: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3",
        compact && "bg-white"
      )}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-lg font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function InsightPanel({
  title,
  items,
  icon,
  tone = "neutral",
}: {
  title: string;
  items: string[];
  icon?: ReactNode;
  tone?: "neutral" | "highlight";
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-4",
        tone === "highlight"
          ? "border-amber-200 bg-amber-50/60"
          : "border-slate-200 bg-slate-50/70"
      )}
    >
      <div className="flex items-center gap-2">
        {icon}
        <p className="text-sm font-semibold text-slate-900">{title}</p>
      </div>
      <ul className="mt-3 space-y-2 text-sm text-slate-700">
        {items.map((item, index) => (
          <li key={`${item}-${index}`} className="flex items-start gap-2">
            <span className="mt-1 h-1.5 w-1.5 rounded-full bg-slate-500" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TrendCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <div className="mt-3 h-50 md:h-65">{children}</div>
    </div>
  );
}

function IssueMixGroupCard({
  title,
  description,
  total,
  data,
}: {
  title: string;
  description: string;
  total: number;
  data: SpeechOverviewInsights["diagnostics"]["issueGroups"][number]["items"];
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
          {total} issues
        </span>
      </div>
      <div className="mt-3 h-60">
        <IssueTypeDistributionChart
          data={data}
          height={240}
          innerRadius={48}
          showLabels={false}
        />
      </div>
    </div>
  );
}

function MetricTrendChart({
  data,
  series,
}: {
  data: SpeechMetricTrendPoint[];
  series: Array<{ key: keyof SpeechMetricTrendPoint; label: string }>;
}) {
  const chartData = data.map((point) => {
    const row: Record<string, string | number | null> = {
      date: point.date,
    };
    series.forEach((metric) => {
      const value = point[metric.key];
      row[metric.label] = typeof value === "number" ? value : null;
    });
    return row;
  });

  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={chartData} margin={{ top: 12, right: 20, left: 0, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 11, fill: "#64748b" }}
        />
        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
        <Tooltip
          contentStyle={{
            borderRadius: 12,
            border: "1px solid #e2e8f0",
            boxShadow: "0px 8px 20px rgba(15, 23, 42, 0.08)",
          }}
        />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {series.map((metric, index) => (
          <Line
            key={metric.label}
            type="monotone"
            dataKey={metric.label}
            stroke={SERIES_COLORS[index % SERIES_COLORS.length]}
            strokeWidth={2}
            dot={false}
            connectNulls
            activeDot={{ r: 4 }}
          />
        ))}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

function CadenceChart({
  data,
}: {
  data: Array<{ date: string; sessions: number; minutes: number }>;
}) {
  const chartData = data.map((point, index) => {
    if (index % 7 === 0 || index === data.length - 1) {
      return { ...point, dateLabel: formatDayLabel(point.date) };
    }
    return { ...point, dateLabel: "" };
  });

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis
            dataKey="dateLabel"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "#64748b" }}
          />
          <YAxis
            yAxisId="left"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "#64748b" }}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "#64748b" }}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 12,
              border: "1px solid #e2e8f0",
              boxShadow: "0px 8px 20px rgba(15, 23, 42, 0.08)",
            }}
            labelFormatter={(_, payload) => {
              const date = payload?.[0]?.payload?.date;
              return typeof date === "string" ? formatDayLabel(date) : "";
            }}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar
            yAxisId="left"
            dataKey="sessions"
            name="Sessions"
            barSize={10}
            radius={[6, 6, 0, 0]}
            fill="#99f6e4"
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="minutes"
            name="Minutes"
            stroke="#0f766e"
            strokeWidth={2}
            dot={false}
            connectNulls
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function ChartEmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 text-center text-sm text-slate-500">
      {message}
    </div>
  );
}

function formatDayLabel(value: string) {
  const parsed = new Date(`${value}T00:00:00`);
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function formatMinutes(value: number) {
  if (value <= 0) return "0m";
  if (value < 60) return `${value}m`;
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return `${hours}h ${minutes}m`;
}

function buildDurationTiles(
  sessions: SpeechOverviewInsights["recentSessions"]
): Array<{ label: string; value: string }> {
  const durations = sessions
    .map((session) => session.duration)
    .filter((duration) => duration > 0);

  if (!durations.length) {
    return [
      { label: "Average duration", value: "—" },
      { label: "Shortest run", value: "—" },
      { label: "Longest run", value: "—" },
    ];
  }

  const average = Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length);
  const shortest = Math.min(...durations);
  const longest = Math.max(...durations);

  return [
    { label: "Average duration", value: formatDuration(average) },
    { label: "Shortest run", value: formatDuration(shortest) },
    { label: "Longest run", value: formatDuration(longest) },
  ];
}


function SpeechScoreHero({
  headline,
  momentumLabel,
  onExportPdf,
}: {
  headline: SpeechOverviewInsights["headline"];
  momentumLabel: string;
  onExportPdf?: () => void;
}) {
  const score = Math.max(0, Math.min(100, headline.averageScore || 0));
  const circumference = 2 * Math.PI * 42;
  const dashLength = (score / 100) * circumference;
  const readiness =
    score >= 80
      ? { label: "Confident", tone: "good" as const }
      : score >= 60
        ? { label: "Building", tone: "good" as const }
        : score >= 40
          ? { label: "Practice mode", tone: "warn" as const }
          : { label: "Just starting", tone: "warn" as const };

  return (
    <header
      className="relative grid items-center gap-7 overflow-hidden rounded-canvas-lg p-6 text-white"
      style={{
        gridTemplateColumns: "auto 1fr auto",
        background:
          "linear-gradient(135deg, #0F1B2A 0%, #1A2638 55%, #2a1f55 100%)",
        boxShadow:
          "0 12px 32px -16px rgba(15,27,42,0.45), 0 1px 2px rgba(15,27,42,0.06)",
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 95% 15%, rgba(107,76,216,0.5), transparent 45%), radial-gradient(circle at 5% 110%, rgba(14,104,179,0.4), transparent 50%), radial-gradient(circle at 40% 30%, rgba(245,158,11,0.10), transparent 35%)",
        }}
      />

      <div className="relative shrink-0 flex flex-col items-center gap-2 max-md:mx-auto">
      <div
        className="relative h-44 w-44"
        aria-label={`Speech score ${headline.averageScore} out of 100`}
      >
        <svg width="176" height="176" viewBox="0 0 100 100" className="-rotate-90">
          <defs>
            <linearGradient id="speechGauge" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#5DA8FF" />
              <stop offset="60%" stopColor="#9C7DF2" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <circle
            cx="50"
            cy="50"
            r="42"
            stroke="rgba(255,255,255,0.10)"
            strokeWidth="9"
            fill="none"
          />
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            stroke="url(#speechGauge)"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={`${dashLength.toFixed(2)} ${circumference.toFixed(2)}`}
            style={{
              filter: "drop-shadow(0 0 12px rgba(107,76,216,0.55))",
            }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative">
            <span className="block text-[48px] font-bold leading-none text-white tabular-nums tracking-tight text-center">
              {headline.averageScore}
            </span>
            <span className="absolute left-full bottom-1 ml-1 text-sm text-white/60">
              /100
            </span>
          </div>
        </div>
      </div>

      <span
        className={cn(
          "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider",
          readiness.tone === "good"
            ? "border-[rgba(74,222,128,0.45)] bg-[rgba(74,222,128,0.18)] text-[#B8F0C8]"
            : "border-[rgba(245,158,11,0.45)] bg-[rgba(245,158,11,0.18)] text-[#FDE68A]",
        )}
      >
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            readiness.tone === "good" ? "bg-[#4ADE80]" : "bg-[#F59E0B]",
          )}
        />
        {readiness.label}
      </span>
      </div>

      <div className="relative min-w-0">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white/80">
          Speech overview · {headline.totalRuns}{" "}
          {headline.totalRuns === 1 ? "run" : "runs"}
        </span>
        <h1 className="mt-2.5 text-[26px] font-bold leading-tight tracking-tight">
          {headline.scoreDelta > 0
            ? "Your delivery is trending up."
            : headline.scoreDelta < 0
              ? "A small dip — easy to recover."
              : headline.totalRuns === 0
                ? "Ready to start practicing?"
                : "Steady run — keep the cadence."}
        </h1>
        <p className="mt-2 max-w-[60ch] text-[15px] leading-snug text-white/80">
          {headline.totalRuns === 0
            ? "Record your first session and we'll start charting clarity, pace, and confidence over time."
            : `${headline.streakDays > 0 ? `${headline.streakDays}-day streak. ` : ""}Average is ${headline.averageScore}/100 across ${headline.totalRuns} ${headline.totalRuns === 1 ? "run" : "runs"} — best run ${headline.bestScore}/100.`}
        </p>
        <div className="mt-3.5 flex flex-wrap gap-2">
          <HeroMetaChip label={`Momentum ${momentumLabel}`} />
          <HeroMetaChip
            label={`${formatMinutes(headline.totalPracticeMinutes)} practiced`}
          />
          {headline.streakDays > 0 ? (
            <HeroMetaChip label={`${headline.streakDays}-day streak`} />
          ) : null}
        </div>
      </div>

      <div className="relative flex flex-col gap-2 max-md:flex-row">
        <Link
          href="/speech/coach"
          className="inline-flex items-center justify-center gap-2 rounded-canvas-md bg-white px-4 py-2.5 text-[13px] font-bold text-[#0F1B2A] hover:bg-[#F2F4F8]"
        >
          <Play className="h-3.5 w-3.5" /> Practice again
        </Link>
        <Link
          href="/speech/history"
          className="inline-flex items-center justify-center gap-2 rounded-canvas-md border border-white/20 bg-white/10 px-4 py-2.5 text-[13px] font-bold text-white hover:bg-white/20"
        >
          <FileText className="h-3.5 w-3.5" /> View history
        </Link>
        <button
          type="button"
          onClick={onExportPdf}
          className="inline-flex items-center justify-center gap-2 rounded-canvas-md border border-white/20 bg-white/10 px-4 py-2.5 text-[13px] font-bold text-white hover:bg-white/20 disabled:opacity-60 disabled:cursor-not-allowed"
          disabled={!onExportPdf}
        >
          <Download className="h-3.5 w-3.5" /> Export PDF
        </button>
      </div>
    </header>
  );
}

function HeroMetaChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-2.5 py-1 text-[12px] text-white/85">
      {label}
    </span>
  );
}


function KpiCard({
  accent,
  label,
  value,
  unit,
  delta,
  deltaTone,
}: {
  accent: "blue" | "violet" | "mint" | "amber" | "rose";
  label: string;
  value: string;
  unit?: string;
  delta?: string;
  deltaTone?: "up" | "down" | "flat";
}) {
  const accentBg: Record<typeof accent, string> = {
    blue: "before:bg-[#0E68B3]",
    violet: "before:bg-[#6B4CD8]",
    mint: "before:bg-[#03893D]",
    amber: "before:bg-[#F59E0B]",
    rose: "before:bg-[#E0061F]",
  };
  const tone =
    deltaTone === "up"
      ? "text-[#027634]"
      : deltaTone === "down"
        ? "text-[#CF4A00]"
        : "text-[#6A7883]";

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-canvas-lg border border-[#E8EAEC] bg-white px-4 py-3.5",
        "before:absolute before:left-0 before:top-0 before:bottom-0 before:w-0.75 before:content-['']",
        accentBg[accent],
      )}
    >
      <p className="text-[11px] font-bold uppercase tracking-wider text-[#6A7883]">
        {label}
      </p>
      <p className="mt-1 text-[24px] font-bold leading-none text-[#2B3B45] tracking-tight tabular-nums">
        {value}
        {unit ? (
          <span className="text-[12px] font-normal text-[#6A7883] ml-0.5">
            {unit}
          </span>
        ) : null}
      </p>
      {delta ? (
        <p className={cn("mt-1.5 text-[11px] font-bold", tone)}>{delta}</p>
      ) : null}
    </div>
  );
}
