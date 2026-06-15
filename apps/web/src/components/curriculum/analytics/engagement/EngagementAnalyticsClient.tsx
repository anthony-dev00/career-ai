"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { EngagementData } from "@/lib/curriculum/analytics-queries";

interface EngagementAnalyticsClientProps {
  role: string;
}

type Range = "7d" | "30d" | "90d";

const TOOL_LABELS: Record<string, string> = {
  CV_ANALYSIS: "CV Analysis",
  CV_BUILDER: "CV Builder",
  AI_INTERVIEW: "AI Interview",
  SPEECH_COACH: "Speech Coach",
  WORK_SIMULATION: "Work Simulation",
};

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

export function EngagementAnalyticsClient({ role: _role }: EngagementAnalyticsClientProps) {
  const [data, setData] = useState<EngagementData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<Range>("30d");

  const load = useCallback(async (r: Range) => {
    setLoading(true);
    setError(null);
    try {
      const days = r === "7d" ? 7 : r === "30d" ? 30 : 90;
      const from = daysAgo(days);
      const to = new Date().toISOString().slice(0, 10);
      const res = await fetch(
        `/api/curriculum/manage/analytics/engagement?from=${from}&to=${to}`,
      );
      if (!res.ok) throw new Error("Failed to load engagement data");
      const body = (await res.json()) as EngagementData;
      setData(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(range); }, [load, range]);

  if (error) {
    return (
      <div className="mt-8 flex items-center gap-2 text-sm text-destructive">
        <AlertTriangle className="h-4 w-4" />
        {error}
      </div>
    );
  }

  const dailyData = (data?.dailyActive ?? []).map((b) => ({
    date: b.date.slice(5),
    students: b.count,
  }));

  const toolData = (data?.toolUsage ?? []).map((t) => ({
    tool: TOOL_LABELS[t.toolType] ?? t.toolType,
    sessions: t.sessionCount,
  }));

  return (
    <div className="mt-6 space-y-6">
      {/* Range selector */}
      <div className="flex gap-1">
        {(["7d", "30d", "90d"] as Range[]).map((r) => (
          <button
            key={r}
            onClick={() => setRange(r)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              range === r
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            {r === "7d" ? "7 days" : r === "30d" ? "30 days" : "90 days"}
          </button>
        ))}
      </div>

      {/* Daily active students */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daily Active Students</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-56 w-full" />
          ) : dailyData.length === 0 ? (
            <p className="text-sm text-muted-foreground">No engagement data for this period.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={dailyData} margin={{ left: -10 }}>
                <defs>
                  <linearGradient id="engGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10 }}
                  interval={Math.max(1, Math.floor(dailyData.length / 10))}
                />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip formatter={(v) => [v, "Active Students"]} />
                <Area
                  type="monotone"
                  dataKey="students"
                  stroke="hsl(var(--chart-1))"
                  strokeWidth={2}
                  fill="url(#engGradient)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Tool usage breakdown */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tool Usage</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-48 w-full" />
          ) : toolData.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tool sessions recorded.</p>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={toolData} margin={{ left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="tool" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip formatter={(v) => [v, "Sessions"]} />
                <Bar dataKey="sessions" fill="hsl(var(--chart-2))" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Quick stats */}
      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Total Active Days",
              value: dailyData.filter((d) => d.students > 0).length,
            },
            {
              label: "Peak Day",
              value: dailyData.reduce((m, d) => (d.students > m.students ? d : m), { date: "—", students: 0 }).students,
            },
            {
              label: "Total Tool Sessions",
              value: toolData.reduce((s, t) => s + t.sessions, 0),
            },
            {
              label: "Top Tool",
              value: toolData[0]?.tool ?? "—",
            },
          ].map((stat) => (
            <Card key={stat.label}>
              <CardContent className="pt-4">
                <p className="text-sm text-muted-foreground">{stat.label}</p>
                <p className="mt-1 text-2xl font-semibold">{stat.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
