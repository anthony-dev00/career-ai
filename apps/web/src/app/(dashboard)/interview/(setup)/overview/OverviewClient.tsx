"use client";

import { useCallback, useRef } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileText,
  Flame,
  Headset,
  Maximize2,
  Play,
  Sparkles,
  Target,
} from "lucide-react";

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
import { ScoreTrendline, type ScoreTrendlinePoint } from "@/components/dashboard/ScoreTrendline";
import { SectionPerformanceRadar } from "@/components/charts";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";
import { StartTutorialButton } from "@/components/interview/StartTutorialButton";
import { cn } from "@/lib/utils";


export type SkillRowData = {
  field: string;
  label: string;
  score: number | null;
  pct: number;
  statusLabel: string;
  statusTone: "success" | "warning" | "danger";
};

export type RecentSessionRowData = {
  id: string;
  cluster: string;
  createdAt: string;
  sessionScore: number | null;
  statusTone: "success" | "warning" | "danger" | null;
};

export type CoachingQueueItem = {
  id: string;
  title: string;
  fix: string;
  severity: "high" | "medium" | "low";
};

export type DimensionScoreItem = {
  section: string;
  score: number;
  improvement: number;
  trend: "up" | "down" | "stable";
};

export type OverviewClientProps = {
  activeSessionId: string | null;
  hasCompletedRuns: boolean;
  clampedOverall: number | null;
  readinessPillColor: "success" | "warning" | "danger";
  readinessLabel: string | null;
  sessionsCompleted: number;
  lastUpdated: string | null;
  careerLabel: string;
  coachFeedback: Array<{ text: string; type: "tip" | "success" }>;
  skillRows: SkillRowData[];
  recentSessionRows: RecentSessionRowData[];
  latestScore: number | null;
  bestScore: number | null;
  scoreDelta: number;
  streakDays: number;
  totalPracticeMinutes: number;
  trendlineSeries: ScoreTrendlinePoint[];
  dimensionScores: DimensionScoreItem[];
  coachingWins: string[];
  coachingFocus: string[];
  coachingQueue: CoachingQueueItem[];
  coachingNextActions: string[];
};

const SEVERITY_BADGE: Record<CoachingQueueItem["severity"], string> = {
  high: "bg-red-100 text-red-700 border-red-200",
  medium: "bg-amber-100 text-amber-700 border-amber-200",
  low: "bg-emerald-100 text-emerald-700 border-emerald-200",
};

function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return "—";
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const time = date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  return isToday
    ? `Today ${time}`
    : `${date.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })} ${time}`;
}

function formatMinutes(value: number): string {
  if (value <= 0) return "0m";
  if (value < 60) return `${value}m`;
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

export function OverviewClient({
  activeSessionId,
  hasCompletedRuns,
  clampedOverall,
  readinessPillColor,
  readinessLabel,
  sessionsCompleted,
  lastUpdated,
  careerLabel,
  coachFeedback,
  skillRows,
  recentSessionRows,
  latestScore,
  bestScore,
  scoreDelta,
  streakDays,
  totalPracticeMinutes,
  trendlineSeries,
  dimensionScores,
  coachingWins,
  coachingFocus,
  coachingQueue,
  coachingNextActions,
}: OverviewClientProps) {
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

  const momentumLabel =
    scoreDelta === 0
      ? "Stable"
      : `${scoreDelta > 0 ? "+" : ""}${scoreDelta}`;

  return (
    <div className="space-y-6" data-tour="interview-overview" data-interview-overview-print="root">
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
          header[role="banner"] {
            display: none !important;
          }
          [data-interview-overview-print="root"] a,
          [data-interview-overview-print="root"] button {
            display: none !important;
          }
          [data-interview-overview-print="root"] {
            color-adjust: exact !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          [data-interview-overview-print="root"] section,
          [data-interview-overview-print="root"] header,
          [data-interview-overview-print="root"] > div > div {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-bold tracking-tight text-slate-900">
            Interview overview
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Track readiness, skills, and your most recent runs.
          </p>
        </div>
        <StartTutorialButton moduleId="interview" />
      </div>

      {activeSessionId && (
        <div
          className="relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl px-4 py-3 text-white"
          style={{
            background:
              "linear-gradient(135deg, #0F1B2A 0%, #1A2638 55%, #2a1f55 100%)",
            boxShadow:
              "0 8px 24px -16px rgba(15,27,42,0.5), 0 1px 2px rgba(15,27,42,0.06)",
          }}
        >
          <div className="relative flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-[#4ADE80]" />
            <span className="text-[13px] font-bold uppercase tracking-wider text-white">
              Interview session completed
            </span>
          </div>
          <Link
            href={`/interview/${activeSessionId}/score`}
            className="relative inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-[13px] font-bold text-[#0F1B2A] hover:bg-[#F2F4F8]"
          >
            View detailed scorecard
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {!hasCompletedRuns ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
          <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E0EBF5]">
              <Headset className="h-8 w-8 text-[#2B7ABC]" />
            </div>
            <div className="space-y-1.5">
              <p className="text-[20px] font-bold tracking-tight text-slate-900">
                No interview sessions yet
              </p>
              <p className="text-sm text-slate-600 max-w-sm">
                Start a new session to unlock analytics, skills tracking, and
                AI coach feedback.
              </p>
            </div>
            <Button
              asChild
              className="rounded-lg bg-linear-to-t from-blue-900 to-blue-700 text-white"
            >
              <Link href="/interview/new">
                Start your first interview
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <>
          <InterviewScoreHero
            clampedOverall={clampedOverall}
            readinessLabel={readinessLabel}
            readinessPillColor={readinessPillColor}
            sessionsCompleted={sessionsCompleted}
            bestScore={bestScore}
            scoreDelta={scoreDelta}
            streakDays={streakDays}
            totalPracticeMinutes={totalPracticeMinutes}
            careerLabel={careerLabel}
            momentumLabel={momentumLabel}
            lastUpdated={lastUpdated}
            onExportPdf={handleExportPdf}
          />

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <KpiCard
              accent="blue"
              label="Latest score"
              value={latestScore === null ? "—" : `${latestScore}`}
              unit={latestScore === null ? undefined : "/100"}
              delta={
                scoreDelta === 0
                  ? "stable"
                  : `${scoreDelta > 0 ? "▲" : "▼"} ${Math.abs(scoreDelta)} vs prior`
              }
              deltaTone={
                scoreDelta > 0
                  ? "up"
                  : scoreDelta < 0
                    ? "down"
                    : "flat"
              }
            />
            <KpiCard
              accent="violet"
              label="Readiness"
              value={clampedOverall === null ? "—" : `${clampedOverall}`}
              unit={clampedOverall === null ? undefined : "/100"}
              delta={`across ${sessionsCompleted} ${sessionsCompleted === 1 ? "run" : "runs"}`}
              deltaTone="flat"
            />
            <KpiCard
              accent="mint"
              label="Best score"
              value={bestScore === null ? "—" : `${bestScore}`}
              unit={bestScore === null ? undefined : "/100"}
              delta="peak performance"
              deltaTone="up"
            />
            <KpiCard
              accent="amber"
              label="Streak"
              value={`${streakDays}`}
              unit={streakDays === 1 ? " day" : " days"}
              delta={streakDays > 0 ? "keep going" : "start today"}
              deltaTone={streakDays > 0 ? "up" : "flat"}
            />
            <KpiCard
              accent="rose"
              label="Practice time"
              value={formatMinutes(totalPracticeMinutes)}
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
                    Trendline, dimension radar, coaching queue, and skills breakdown.
                  </p>
                </div>
                <Maximize2 className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:scale-110" />
              </button>
            </DialogTrigger>
            <DialogContent className="flex max-w-6xl max-h-[90vh] flex-col">
              <DialogHeader className="shrink-0">
                <DialogTitle>Detailed Analytics</DialogTitle>
                <DialogDescription>
                  Score trendline, dimension radar, coaching queue, and skills breakdown.
                </DialogDescription>
              </DialogHeader>
              <div className="min-h-0 flex-1 space-y-6 overflow-y-auto pr-1">

          <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <div className="h-6 w-1.5 rounded-full bg-blue-700" aria-hidden />
              <p className="text-base font-bold text-slate-900">
                Main score trendline
              </p>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Score movement across your most recent completed runs.
            </p>
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3">
              {trendlineSeries.length ? (
                <ScoreTrendline data={trendlineSeries} />
              ) : (
                <ChartEmptyState message="No scored sessions available yet." />
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
              <p className="text-lg font-semibold text-slate-900">
                Dimension health
              </p>
              <p className="text-sm text-slate-600">
                Content, structure, technical depth, seniority signal, clarity,
                and confidence balance.
              </p>
              <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                {dimensionScores.length ? (
                  <SectionPerformanceRadar
                    data={dimensionScores}
                    height={320}
                    showComparison
                  />
                ) : (
                  <ChartEmptyState message="Dimension scores appear after completed runs." />
                )}
              </div>
            </div>

            <div className="space-y-4">
              <InsightPanel
                title="Momentum wins"
                icon={<Sparkles className="h-4 w-4 text-teal-600" />}
                items={
                  coachingWins.length
                    ? coachingWins
                    : ["Complete additional runs to reveal winning trends."]
                }
              />
              <InsightPanel
                title="Next focus"
                tone="highlight"
                icon={<Target className="h-4 w-4 text-amber-600" />}
                items={
                  coachingFocus.length
                    ? coachingFocus
                    : [
                        "No weak zones detected yet. Keep practicing for richer guidance.",
                      ]
                }
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <div
                    className="h-6 w-1.5 rounded-full bg-blue-700"
                    aria-hidden
                  />
                  <p className="text-base font-bold text-slate-900">
                    Coaching queue
                  </p>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Ranked actions from your weakest interview dimensions.
                </p>
              </div>
              <Button
                asChild
                className="rounded-lg bg-linear-to-t from-blue-900 to-blue-700 text-white"
              >
                <Link href="/interview/new" className="gap-2">
                  <Play className="h-4 w-4" />
                  Practice now
                </Link>
              </Button>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)]">
              <div className="space-y-3">
                {coachingQueue.length ? (
                  coachingQueue.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {item.title}
                        </p>
                        <Badge
                          variant="outline"
                          className={cn(
                            "capitalize",
                            SEVERITY_BADGE[item.severity],
                          )}
                        >
                          {item.severity}
                        </Badge>
                      </div>
                      <p className="mt-2 text-sm text-slate-600">{item.fix}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="rounded-lg"
                        >
                          <Link href="/interview/new">
                            Practice this
                            <ArrowUpRight className="ml-2 h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  ))
                ) : (
                  <ChartEmptyState message="No active coaching queue right now — your scores are tracking well." />
                )}
              </div>

              <div className="space-y-4">
                <InsightPanel
                  title="Next 7-day plan"
                  icon={<CheckCircle2 className="h-4 w-4 text-teal-600" />}
                  items={coachingNextActions}
                />
                <InsightPanel
                  title="What improved recently"
                  icon={<Flame className="h-4 w-4 text-emerald-600" />}
                  items={
                    coachingWins.length
                      ? coachingWins
                      : ["We'll highlight improvements after additional runs."]
                  }
                />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#2B7ABC] shrink-0" />
              <p className="text-base font-bold text-slate-900">
                AI coach feedback
              </p>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Quick reads from your aggregate skills.
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {coachFeedback.map((item, index) => (
                <CoachAlert
                  key={index}
                  text={item.text}
                  tone={item.type}
                />
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
            <p className="text-lg font-semibold text-slate-900">
              Interview skills
            </p>
            <p className="text-sm text-slate-600">
              Where you stand on the dimensions interviewers weigh most.
            </p>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {skillRows.map((skill) => (
                <SkillBar key={skill.field} skill={skill} />
              ))}
            </div>
          </div>

              </div>
            </DialogContent>
          </Dialog>

          {recentSessionRows.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-semibold text-slate-900">
                    Recent sessions
                  </p>
                  <p className="text-sm text-slate-600">
                    Latest runs with scoring status and deep links.
                  </p>
                </div>
                <Button
                  asChild
                  variant="outline"
                  className="rounded-lg border-blue-200 bg-blue-50 text-slate-900"
                >
                  <Link href="/interview/history">View full history</Link>
                </Button>
              </div>
              <div className="mt-4 space-y-3">
                {recentSessionRows.map((session) => (
                  <div
                    key={session.id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {formatTimestamp(session.createdAt)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {session.cluster}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {session.sessionScore !== null && session.statusTone ? (
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-1 text-xs font-semibold",
                            session.statusTone === "success"
                              ? "bg-emerald-50 text-emerald-700"
                              : session.statusTone === "warning"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-rose-50 text-rose-700",
                          )}
                        >
                          {`${session.sessionScore}/100`}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">No score</span>
                      )}
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="rounded-lg"
                      >
                        <Link href={`/interview/${session.id}/score`}>
                          Open
                          <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      <ModuleTourWrapper moduleId="interview" enabled={true} />
    </div>
  );
}


function InterviewScoreHero({
  clampedOverall,
  readinessLabel,
  readinessPillColor,
  sessionsCompleted,
  bestScore,
  scoreDelta,
  streakDays,
  totalPracticeMinutes,
  careerLabel,
  momentumLabel,
  lastUpdated,
  onExportPdf,
}: {
  clampedOverall: number | null;
  readinessLabel: string | null;
  readinessPillColor: "success" | "warning" | "danger";
  sessionsCompleted: number;
  bestScore: number | null;
  scoreDelta: number;
  streakDays: number;
  totalPracticeMinutes: number;
  careerLabel: string;
  momentumLabel: string;
  lastUpdated: string | null;
  onExportPdf?: () => void;
}) {
  const score = Math.max(0, Math.min(100, clampedOverall ?? 0));
  const circumference = 2 * Math.PI * 42;
  const dashLength = (score / 100) * circumference;
  const isGoodTone = readinessPillColor === "success";

  return (
    <header
      className="relative grid items-center gap-7 overflow-hidden rounded-2xl p-6 text-white"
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
        aria-label={`Readiness score ${clampedOverall ?? 0} out of 100`}
      >
        <svg width="176" height="176" viewBox="0 0 100 100" className="-rotate-90">
          <defs>
            <linearGradient id="interviewGauge" x1="0%" y1="0%" x2="100%" y2="100%">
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
            stroke="url(#interviewGauge)"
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
              {clampedOverall ?? "—"}
            </span>
            <span className="absolute left-full bottom-1 ml-1 text-sm text-white/60">
              /100
            </span>
          </div>
        </div>
      </div>

      {readinessLabel ? (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider",
            isGoodTone
              ? "border-[rgba(74,222,128,0.45)] bg-[rgba(74,222,128,0.18)] text-[#B8F0C8]"
              : "border-[rgba(245,158,11,0.45)] bg-[rgba(245,158,11,0.18)] text-[#FDE68A]",
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              isGoodTone ? "bg-[#4ADE80]" : "bg-[#F59E0B]",
            )}
          />
          {readinessLabel}
        </span>
      ) : null}
      </div>

      <div className="relative min-w-0">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white/80">
          Interview overview · {sessionsCompleted}{" "}
          {sessionsCompleted === 1 ? "run" : "runs"}
        </span>
        <h1 className="mt-2.5 text-[26px] font-bold leading-tight tracking-tight">
          {scoreDelta > 0
            ? "Your readiness is trending up."
            : scoreDelta < 0
              ? "A small dip — easy to recover."
              : sessionsCompleted === 0
                ? "Ready to start practicing?"
                : "Steady run — keep the cadence."}
        </h1>
        <p className="mt-2 max-w-[60ch] text-[15px] leading-snug text-white/80">
          {sessionsCompleted === 0
            ? "Run your first interview and we'll start tracking content, structure, and confidence over time."
            : `Average is ${clampedOverall ?? "—"}/100 across ${sessionsCompleted} ${sessionsCompleted === 1 ? "run" : "runs"}${bestScore !== null ? ` — best run ${bestScore}/100` : ""}.`}
        </p>
        <div className="mt-3.5 flex flex-wrap gap-2">
          <HeroMetaChip label={`Momentum ${momentumLabel}`} />
          {totalPracticeMinutes > 0 ? (
            <HeroMetaChip label={`${formatMinutes(totalPracticeMinutes)} practiced`} />
          ) : null}
          {streakDays > 0 ? (
            <HeroMetaChip label={`${streakDays}-day streak`} />
          ) : null}
          {careerLabel !== "General" ? (
            <HeroMetaChip label={careerLabel} />
          ) : null}
          {lastUpdated ? (
            <HeroMetaChip label={`Last run · ${formatTimestamp(lastUpdated)}`} />
          ) : null}
        </div>
      </div>

      <div className="relative flex flex-col gap-2 max-md:flex-row">
        <Link
          href="/interview/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-[13px] font-bold text-[#0F1B2A] hover:bg-[#F2F4F8]"
        >
          <Play className="h-3.5 w-3.5" /> Practice again
        </Link>
        <Link
          href="/interview/history"
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-[13px] font-bold text-white hover:bg-white/20"
        >
          <FileText className="h-3.5 w-3.5" /> View history
        </Link>
        <button
          type="button"
          onClick={onExportPdf}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-[13px] font-bold text-white hover:bg-white/20 disabled:opacity-60 disabled:cursor-not-allowed"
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
        : "text-slate-500";

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm",
        "before:absolute before:left-0 before:top-0 before:bottom-0 before:w-0.75 before:content-['']",
        accentBg[accent],
      )}
    >
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-[24px] font-bold leading-none text-slate-900 tracking-tight tabular-nums">
        {value}
        {unit ? (
          <span className="text-[12px] font-normal text-slate-500 ml-0.5">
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


function InsightPanel({
  title,
  items,
  icon,
  tone = "neutral",
}: {
  title: string;
  items: string[];
  icon?: React.ReactNode;
  tone?: "neutral" | "highlight";
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-4",
        tone === "highlight"
          ? "border-amber-200 bg-amber-50/60"
          : "border-slate-200 bg-slate-50/70",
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

function ChartEmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center text-sm text-slate-500">
      {message}
    </div>
  );
}


function SkillBar({ skill }: { skill: SkillRowData }) {
  const barColor =
    skill.statusTone === "success"
      ? "bg-emerald-500"
      : skill.statusTone === "warning"
        ? "bg-amber-500"
        : "bg-rose-500";
  const pillBg =
    skill.statusTone === "success"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : skill.statusTone === "warning"
        ? "bg-amber-50 text-amber-700 border-amber-200"
        : "bg-rose-50 text-rose-700 border-rose-200";

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-900">{skill.label}</p>
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold tabular-nums text-slate-900">
            {skill.score !== null ? `${Math.round(skill.score)}/100` : "—"}
          </span>
          <Badge variant="outline" className={cn("capitalize", pillBg)}>
            {skill.statusLabel}
          </Badge>
        </div>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
        <div
          className={cn("h-full rounded-full", barColor)}
          style={{ width: `${Math.max(2, Math.min(100, skill.pct))}%` }}
        />
      </div>
    </div>
  );
}


function CoachAlert({
  text,
  tone,
}: {
  text: string;
  tone: "tip" | "success";
}) {
  const isSuccess = tone === "success";
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3 py-3",
        isSuccess
          ? "border-emerald-200 bg-emerald-50/60"
          : "border-blue-200 bg-blue-50/60",
      )}
    >
      <span
        className={cn(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
          isSuccess ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700",
        )}
        aria-hidden
      >
        {isSuccess ? "✓" : "i"}
      </span>
      <p className="text-sm leading-snug text-slate-700">{text}</p>
    </div>
  );
}
