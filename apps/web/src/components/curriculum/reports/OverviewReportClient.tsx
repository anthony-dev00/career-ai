"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CompletionReport } from "@/lib/curriculum/manage-reports";
import type { EnhancedClassSummary } from "@/app/api/curriculum/manage/reports/summary/route";

function defaultDateRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(to) };
}

const ORG_COMPLETION_LINE_COLORS = [
  "hsl(var(--chart-1))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
  "#64748b",
  "#0d9488",
  "#c026d3",
  "#ea580c",
];

function completionLineDataKey(classId: string): string {
  return `c_${classId.replace(/[^a-zA-Z0-9]+/g, "_")}`;
}

export function OverviewReportClient() {
  const searchParams = useSearchParams();
  const defaults = defaultDateRange();

  const from = searchParams?.get("from") ?? defaults.from;
  const to = searchParams?.get("to") ?? defaults.to;
  const teacherId = searchParams?.get("teacherId") ?? "";
  const curriculumId = searchParams?.get("curriculumId") ?? "";
  const startedAfter = searchParams?.get("startedAfter") ?? "";
  const startedBefore = searchParams?.get("startedBefore") ?? "";

  const [summary, setSummary] = useState<EnhancedClassSummary[]>([]);
  const [orgCompletionSeries, setOrgCompletionSeries] = useState<CompletionReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams({ from, to });
      if (teacherId) sp.set("teacherId", teacherId);
      if (curriculumId) sp.set("curriculumId", curriculumId);
      if (startedAfter) sp.set("startedAfter", startedAfter);
      if (startedBefore) sp.set("startedBefore", startedBefore);

      const sumRes = await fetch(`/api/curriculum/manage/reports/summary?${sp.toString()}`);
      if (!sumRes.ok) {
        const j = await sumRes.json().catch(() => ({}));
        throw new Error(j?.error ?? "Failed to load summary");
      }

      const body = (await sumRes.json()) as { classes: EnhancedClassSummary[] };
      const classesRow = body.classes ?? [];
      setSummary(classesRow);

      const capped = classesRow.slice(0, 24);
      if (capped.length === 0) {
        setOrgCompletionSeries([]);
        return;
      }

      const series = await Promise.all(
        capped.map((c) =>
          fetch(
            `/api/curriculum/manage/reports/completion?classId=${encodeURIComponent(c.classId)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
          ).then(async (r) => {
            if (!r.ok) return null;
            return (await r.json()) as CompletionReport;
          }),
        ),
      );
      setOrgCompletionSeries(series.filter((x): x is CompletionReport => x != null));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load overview");
      setSummary([]);
      setOrgCompletionSeries([]);
    } finally {
      setLoading(false);
    }
  }, [from, to, teacherId, curriculumId, startedAfter, startedBefore]);

  useEffect(() => {
    void load();
  }, [load]);

  const orgMultiLineCompletion = useMemo(() => {
    const withBuckets = orgCompletionSeries.filter((r) => r.buckets.length > 0);
    if (withBuckets.length < 2) return null;
    const n = withBuckets[0].buckets.length;
    if (!withBuckets.every((r) => r.buckets.length === n)) return null;
    const lines = withBuckets.map((r) => ({
      classId: r.classId,
      className: r.className,
      dataKey: completionLineDataKey(r.classId),
    }));
    const data = withBuckets[0].buckets.map((b, i) => {
      const row: Record<string, string | number> = { name: b.label };
      for (const r of withBuckets) {
        row[completionLineDataKey(r.classId)] = r.buckets[i]?.completionPercent ?? 0;
      }
      return row;
    });
    return { data, lines };
  }, [orgCompletionSeries]);

  function buildExportHref() {
    const p = new URLSearchParams({ from, to });
    if (teacherId) p.set("teacherId", teacherId);
    if (curriculumId) p.set("curriculumId", curriculumId);
    if (startedAfter) p.set("startedAfter", startedAfter);
    if (startedBefore) p.set("startedBefore", startedBefore);
    return `/api/curriculum/manage/reports/export?${p.toString()}`;
  }

  if (error) {
    return (
      <p className="text-sm text-destructive" role="alert">{error}</p>
    );
  }

  const tableSummary = [...summary].sort((a, b) => a.completionPercent - b.completionPercent);

  return (
    <div className="space-y-6">
      {summary.length > 0 ? (
        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">
              All classes — completion overview
            </h2>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">Same date range</span>
              <Button variant="outline" size="sm" asChild>
                <a href={buildExportHref()} download>
                  <Download className="mr-2 size-4" />
                  Export CSV
                </a>
              </Button>
            </div>
          </div>
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary} margin={{ top: 8, right: 8, left: 0, bottom: 32 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis
                  dataKey="className"
                  tick={{ fontSize: 10 }}
                  interval={0}
                  angle={-25}
                  textAnchor="end"
                  height={60}
                />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                <Tooltip
                  formatter={(v: number) => [`${v}%`, "Completion"]}
                  labelFormatter={(_, payload) =>
                    (payload?.[0]?.payload as EnhancedClassSummary)?.className ?? ""
                  }
                />
                <Bar dataKey="completionPercent" name="Completion %" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : loading ? (
        <div className="flex h-40 items-center justify-center text-muted-foreground">
          <Loader2 className="size-8 animate-spin" />
        </div>
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">No class data for this range.</p>
      )}

      {orgMultiLineCompletion && (
        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-foreground">
              All classes — completion over time
            </h2>
            <span className="text-xs text-muted-foreground">
              One line per class (up to 24)
            </span>
          </div>
          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={orgMultiLineCompletion.data} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="name" tick={{ fontSize: 9 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                <Tooltip formatter={(v: number) => [`${v}%`, ""]} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {orgMultiLineCompletion.lines.map((ln, i) => (
                  <Line
                    key={ln.classId}
                    type="monotone"
                    dataKey={ln.dataKey}
                    name={ln.className}
                    stroke={ORG_COMPLETION_LINE_COLORS[i % ORG_COMPLETION_LINE_COLORS.length]}
                    strokeWidth={2}
                    dot={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {tableSummary.length > 0 && (
        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <h2 className="text-base font-semibold text-foreground">
            All classes — detail
          </h2>
          <div className="rounded-md border border-border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Class</TableHead>
                  <TableHead>Teacher</TableHead>
                  <TableHead>Curriculum</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead className="text-right">Completion %</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tableSummary.map((row) => (
                  <TableRow key={row.classId}>
                    <TableCell className="font-medium">{row.className}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{row.teacherName}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{row.curriculumName}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {row.startsAt ? new Date(row.startsAt).toLocaleDateString() : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-medium">
                      <span
                        className={
                          row.completionPercent < 50
                            ? "text-destructive"
                            : row.completionPercent < 70
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-green-700 dark:text-green-400"
                        }
                      >
                        {row.completionPercent}%
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      )}
    </div>
  );
}
