/**
 * AssessmentHistory.tsx
 *
 * Drop path: apps/web/src/components/curriculum/widgets/AssessmentHistory.tsx
 *
 * Displays historical assessment data across lessons with line charts for
 * score trends and "growth summary" callouts.
 *
 * Usage (student dashboard):
 *   <AssessmentHistory studentId={userId} classId={classId} />
 *
 * Usage (teacher view):
 *   <AssessmentHistory studentId={targetStudentId} classId={classId} isTeacherView />
 */

"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  TrendingUp,
  TrendingDown,
  Minus,
  ChevronDown,
  ChevronUp,
  BarChart2,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ─── Recharts dynamic imports (no SSR) ───────────────────────────────────────
// All cast to any — recharts defaultProps typing conflicts with next/dynamic
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const LineChart = dynamic<any>(() => import("recharts").then((m) => m.LineChart as any), { ssr: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Line = dynamic<any>(() => import("recharts").then((m) => m.Line as any), { ssr: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const XAxis = dynamic<any>(() => import("recharts").then((m) => m.XAxis as any), { ssr: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const YAxis = dynamic<any>(() => import("recharts").then((m) => m.YAxis as any), { ssr: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const CartesianGrid = dynamic<any>(() => import("recharts").then((m) => m.CartesianGrid as any), { ssr: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Tooltip = dynamic<any>(() => import("recharts").then((m) => m.Tooltip as any), { ssr: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Legend = dynamic<any>(() => import("recharts").then((m) => m.Legend as any), { ssr: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ResponsiveContainer = dynamic<any>(() => import("recharts").then((m) => m.ResponsiveContainer as any), { ssr: false });

// ─── Types ────────────────────────────────────────────────────────────────────

/**
 * Shape returned by GET /api/curriculum/classes/[classId]/assessment-history
 * (or POST with { studentId } for teacher view).
 */
export interface AssessmentDataPoint {
  /** Display label — "Week 1", "Week 3", etc. */
  weekLabel: string;
  weekNumber: number;
  lessonId: string;
  lessonTitle: string;
  /** assessmentId → dimension → Likert score (1-5) */
  scores: Record<string, Record<string, number>>;
  submittedAt: string;
}

export interface AssessmentHistoryData {
  student: {
    id: string;
    name: string;
  };
  dataPoints: AssessmentDataPoint[];
  /** All unique dimension keys across all assessments (e.g. "communication", "teamwork") */
  dimensions: {
    id: string;
    label: string;
  }[];
}

// Friendly labels for known dimension IDs from assessmentTemplates
const DIMENSION_LABELS: Record<string, string> = {
  communication: "Communication",
  teamwork: "Teamwork",
  problem_solving: "Problem-Solving",
  time_management: "Time Management",
  technology: "Technology",
  leadership: "Leadership",
  creativity: "Creativity",
  adaptability: "Adaptability",
  perseverance: "Perseverance",
  goal_setting: "Goal-Setting",
  goal_clarity: "Goal Clarity",
  skill_readiness: "Skill Readiness",
  support_network: "Support Network",
  financial_literacy: "Financial Literacy",
};

// Chart line colors — cycling palette
const LINE_COLORS = [
  "#6366f1", // indigo
  "#f59e0b", // amber
  "#10b981", // emerald
  "#ef4444", // red
  "#8b5cf6", // violet
  "#06b6d4", // cyan
  "#f97316", // orange
  "#ec4899", // pink
];

// ─── Props ────────────────────────────────────────────────────────────────────

interface AssessmentHistoryProps {
  studentId: string;
  classId: string;
  /** When true, shows student name header */
  isTeacherView?: boolean;
  /** Optional pre-loaded data — if omitted, fetches from API */
  initialData?: AssessmentHistoryData;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function AssessmentHistory({
  studentId,
  classId,
  isTeacherView = false,
  initialData,
}: AssessmentHistoryProps) {
  const [data, setData] = useState<AssessmentHistoryData | null>(
    initialData ?? null
  );
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [expandedSummaries, setExpandedSummaries] = useState(false);

  useEffect(() => {
    if (initialData) return;
    let cancelled = false;

    async function fetchHistory() {
      setLoading(true);
      setError(null);
      try {
        const url = isTeacherView
          ? `/api/curriculum/classes/${classId}/assessment-history?studentId=${studentId}`
          : `/api/curriculum/classes/${classId}/assessment-history`;

        const res = await fetch(url);
        if (!res.ok) throw new Error("Failed to load assessment history");
        const json: AssessmentHistoryData = await res.json();
        if (!cancelled) setData(json);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchHistory();
    return () => {
      cancelled = true;
    };
  }, [studentId, classId, isTeacherView, initialData]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span className="text-sm">Loading assessment history…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
        <AlertCircle className="h-4 w-4 shrink-0" />
        {error}
      </div>
    );
  }

  if (!data || data.dataPoints.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center">
        <BarChart2 className="mx-auto mb-3 h-8 w-8 text-muted-foreground/50" />
        <p className="text-sm font-medium text-muted-foreground">
          No assessment history yet
        </p>
        <p className="mt-1 text-xs text-muted-foreground/70">
          Complete self-assessments in your lessons to see growth over time.
        </p>
      </div>
    );
  }

  const { dimensions, dataPoints } = data;

  // Build chart data: one entry per data point with all dimension scores flat
  const chartData = dataPoints.map((dp) => {
    const entry: Record<string, unknown> = { weekLabel: dp.weekLabel };
    for (const dim of dimensions) {
      // Average across all assessments in this data point for this dimension
      const values = Object.values(dp.scores)
        .map((dimMap) => dimMap[dim.id])
        .filter((v): v is number => v !== undefined);
      entry[dim.id] =
        values.length > 0
          ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
          : null;
    }
    return entry;
  });

  // Compute growth summaries
  const growthSummaries = computeGrowthSummaries(dimensions, dataPoints);

  return (
    <div className="space-y-6">
      {/* Header */}
      {isTeacherView && data.student && (
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
            {data.student.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-sm font-semibold">{data.student.name}</p>
            <p className="text-xs text-muted-foreground">Assessment History</p>
          </div>
        </div>
      )}

      {/* Growth Summaries */}
      {growthSummaries.length > 0 && (
        <div className="rounded-xl border border-border bg-muted/30 p-4">
          <button
            onClick={() => setExpandedSummaries((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="text-sm font-semibold">Growth Highlights</span>
            {expandedSummaries ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </button>
          <div
            className={cn(
              "mt-3 grid gap-2 overflow-hidden transition-all duration-200",
              expandedSummaries
                ? "grid-rows-[1fr]"
                : "grid-rows-[0fr]"
            )}
          >
            <div className="overflow-hidden">
              <div className="grid gap-2 sm:grid-cols-2">
                {growthSummaries.map((summary, i) => (
                  <GrowthSummaryCard key={i} summary={summary} />
                ))}
              </div>
            </div>
          </div>
          {/* Always show top 2 */}
          {!expandedSummaries && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {growthSummaries.slice(0, 2).map((summary, i) => (
                <GrowthSummaryCard key={i} summary={summary} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Line Chart */}
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="mb-1 text-sm font-semibold">Score Trends Over Time</h3>
        <p className="mb-4 text-xs text-muted-foreground">
          Average score (1–5) per skill dimension across lessons
        </p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 4, right: 16, bottom: 4, left: -20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                dataKey="weekLabel"
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                domain={[1, 5]}
                ticks={[1, 2, 3, 4, 5]}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
                formatter={(value: string | number, name: string) => [
                  `${value}/5`,
                  DIMENSION_LABELS[name] ?? name,
                ]}
              />
              <Legend
                formatter={(value: string) => (
                  <span style={{ fontSize: 11, color: "var(--muted-foreground)" }}>
                    {DIMENSION_LABELS[value] ?? value}
                  </span>
                )}
              />
              {dimensions.map((dim, i) => (
                <Line
                  key={dim.id}
                  type="monotone"
                  dataKey={dim.id}
                  stroke={LINE_COLORS[i % LINE_COLORS.length]}
                  strokeWidth={2}
                  dot={{ r: 3, fill: LINE_COLORS[i % LINE_COLORS.length] }}
                  activeDot={{ r: 5 }}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Per-lesson breakdown */}
      {dataPoints.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">Lesson Breakdown</h3>
          <div className="space-y-2">
            {[...dataPoints].reverse().map((dp) => (
              <LessonScoreRow key={dp.lessonId} dataPoint={dp} dimensions={dimensions} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface GrowthSummary {
  dimensionLabel: string;
  firstScore: number;
  latestScore: number;
  firstWeek: string;
  latestWeek: string;
  delta: number;
}

function GrowthSummaryCard({ summary }: { summary: GrowthSummary }) {
  const improved = summary.delta > 0;
  const declined = summary.delta < 0;

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border px-3 py-2.5",
        improved
          ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30"
          : declined
          ? "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30"
          : "border-border bg-muted/30"
      )}
    >
      <div
        className={cn(
          "mt-0.5 rounded-full p-1",
          improved
            ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-900 dark:text-emerald-400"
            : declined
            ? "bg-red-100 text-red-600 dark:bg-red-900 dark:text-red-400"
            : "bg-muted text-muted-foreground"
        )}
      >
        {improved ? (
          <TrendingUp className="h-3 w-3" />
        ) : declined ? (
          <TrendingDown className="h-3 w-3" />
        ) : (
          <Minus className="h-3 w-3" />
        )}
      </div>
      <p className="text-xs leading-relaxed text-foreground/80">
        Your{" "}
        <span className="font-semibold">{summary.dimensionLabel}</span> rating{" "}
        {improved ? "went from" : declined ? "dropped from" : "stayed at"}{" "}
        <span className="font-semibold">{summary.firstScore}</span> to{" "}
        <span className="font-semibold">{summary.latestScore}</span> since{" "}
        {summary.firstWeek}
      </p>
    </div>
  );
}

function LessonScoreRow({
  dataPoint,
  dimensions,
}: {
  dataPoint: AssessmentDataPoint;
  dimensions: { id: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);

  // Collect all scores for this data point
  const dimScores: { id: string; label: string; score: number }[] = [];
  for (const dim of dimensions) {
    const values = Object.values(dataPoint.scores)
      .map((d) => d[dim.id])
      .filter((v): v is number => v !== undefined);
    if (values.length > 0) {
      dimScores.push({
        id: dim.id,
        label: DIMENSION_LABELS[dim.id] ?? dim.label,
        score: Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10,
      });
    }
  }

  if (dimScores.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-muted/50 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
            {dataPoint.weekLabel}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {dataPoint.lessonTitle}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-medium">
            avg{" "}
            {(
              dimScores.reduce((a, b) => a + b.score, 0) / dimScores.length
            ).toFixed(1)}
            /5
          </span>
          {open ? (
            <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          )}
        </div>
      </button>
      {open && (
        <div className="border-t border-border px-3 py-2">
          <div className="space-y-1.5">
            {dimScores.map((d) => (
              <div key={d.id} className="flex items-center gap-2">
                <span className="w-28 shrink-0 truncate text-xs text-muted-foreground">
                  {d.label}
                </span>
                <div className="flex-1 overflow-hidden rounded-full bg-muted h-1.5">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${(d.score / 5) * 100}%` }}
                  />
                </div>
                <span className="w-6 shrink-0 text-right text-xs font-medium">
                  {d.score}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function computeGrowthSummaries(
  dimensions: { id: string; label: string }[],
  dataPoints: AssessmentDataPoint[]
): GrowthSummary[] {
  if (dataPoints.length < 2) return [];

  const summaries: GrowthSummary[] = [];

  const firstDp = dataPoints[0];
  const lastDp = dataPoints[dataPoints.length - 1];

  for (const dim of dimensions) {
    const getAvg = (dp: AssessmentDataPoint) => {
      const vals = Object.values(dp.scores)
        .map((d) => d[dim.id])
        .filter((v): v is number => v !== undefined);
      if (vals.length === 0) return null;
      return vals.reduce((a, b) => a + b, 0) / vals.length;
    };

    const first = getAvg(firstDp);
    const last = getAvg(lastDp);

    if (first === null || last === null) continue;

    summaries.push({
      dimensionLabel: DIMENSION_LABELS[dim.id] ?? dim.label,
      firstScore: Math.round(first * 10) / 10,
      latestScore: Math.round(last * 10) / 10,
      delta: Math.round((last - first) * 10) / 10,
      firstWeek: firstDp.weekLabel,
      latestWeek: lastDp.weekLabel,
    });
  }

  // Sort: biggest positive delta first, then biggest negative, then flat
  return summaries.sort((a, b) => {
    if (Math.abs(b.delta) !== Math.abs(a.delta))
      return Math.abs(b.delta) - Math.abs(a.delta);
    return b.delta - a.delta;
  });
}    
