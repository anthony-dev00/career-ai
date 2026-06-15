"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Loader2 } from "lucide-react";

import type { ScoreDistributionReport } from "@/lib/curriculum/manage-reports";
import { useReportsContext } from "./ReportsContext";

function defaultDateRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(to) };
}

export function ScoresReportClient() {
  const { classes } = useReportsContext();
  const searchParams = useSearchParams();

  const defaults = defaultDateRange();
  const classId = searchParams?.get("classId") ?? (classes[0]?.id ?? "");
  const from = searchParams?.get("from") ?? defaults.from;
  const to = searchParams?.get("to") ?? defaults.to;

  const [data, setData] = useState<ScoreDistributionReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!classId) return;
    setLoading(true);
    setError(null);
    try {
      const p = new URLSearchParams({ classId, from, to });
      const res = await fetch(`/api/curriculum/manage/reports/scores?${p.toString()}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error ?? "Failed to load scores report");
      }
      setData((await res.json()) as ScoreDistributionReport);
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

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h2 className="text-base font-semibold text-foreground">Score distributions</h2>
      <p className="text-xs text-muted-foreground">
        Quiz and test submission scores in range (each submission counted)
        {data?.quizAveragePercent != null || data?.testAveragePercent != null
          ? ` — quiz avg ${data.quizAveragePercent ?? "—"}%, test avg ${data.testAveragePercent ?? "—"}%`
          : ""}.
      </p>

      {error ? (
        <p className="text-sm text-destructive" role="alert">{error}</p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {(["quiz", "test"] as const).map((kind) => {
          const hist = kind === "quiz" ? data?.quizHistogram ?? [] : data?.testHistogram ?? [];
          return (
            <div key={kind} className="h-64 min-w-0">
              <p className="text-sm font-medium capitalize mb-2">{kind} histogram</p>
              {loading && !data ? (
                <div className="flex h-full items-center justify-center text-muted-foreground">
                  <Loader2 className="size-6 animate-spin" />
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hist} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis dataKey="label" tick={{ fontSize: 9 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Count" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
