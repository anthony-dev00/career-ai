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
import { Loader2 } from "lucide-react";

import type { CompletionReport } from "@/lib/curriculum/manage-reports";
import { useReportsContext } from "./ReportsContext";

function defaultDateRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(to) };
}

export function CompletionReportClient() {
  const { classes } = useReportsContext();
  const searchParams = useSearchParams();

  const defaults = defaultDateRange();
  const classId = searchParams?.get("classId") ?? (classes[0]?.id ?? "");
  const from = searchParams?.get("from") ?? defaults.from;
  const to = searchParams?.get("to") ?? defaults.to;

  const [data, setData] = useState<CompletionReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!classId) return;
    setLoading(true);
    setError(null);
    try {
      const p = new URLSearchParams({ classId, from, to });
      const res = await fetch(`/api/curriculum/manage/reports/completion?${p.toString()}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error ?? "Failed to load completion report");
      }
      setData((await res.json()) as CompletionReport);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load report");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [classId, from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const chartData = useMemo(() => {
    if (!data) return [];
    if (data.buckets.length > 0) {
      return data.buckets.map((b) => ({ name: b.label, pct: b.completionPercent }));
    }
    return data.byUnit.map((u) => ({
      name: u.unitName.slice(0, 24) + (u.unitName.length > 24 ? "…" : ""),
      pct: u.completionPercent,
    }));
  }, [data]);

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h2 className="text-base font-semibold text-foreground">
        Completion {data?.buckets.length ? "over time" : "by unit"}
      </h2>
      <p className="text-xs text-muted-foreground">
        Share of lesson, quiz, and test cells completed
        {data?.buckets.length
          ? " — counted when activity fell in each week-long bucket"
          : " — select a date range to see week-over-week trends"}.
      </p>

      {error ? (
        <p className="text-sm text-destructive" role="alert">{error}</p>
      ) : null}

      <div className="h-72 w-full min-w-0">
        {loading && !data ? (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <Loader2 className="size-8 animate-spin" />
          </div>
        ) : chartData.length === 0 ? (
          <p className="text-sm text-muted-foreground py-12 text-center">No data for this range.</p>
        ) : data?.buckets.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
              <Tooltip formatter={(v: number) => [`${v}%`, "Completion"]} />
              <Legend />
              <Line type="monotone" dataKey="pct" name="Completion %" stroke="hsl(var(--primary))" strokeWidth={2} dot />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
              <Tooltip formatter={(v: number) => [`${v}%`, "Completion"]} />
              <Bar dataKey="pct" name="Completion %" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
