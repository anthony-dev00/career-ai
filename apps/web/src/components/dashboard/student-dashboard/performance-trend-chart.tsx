"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { WeekScore } from "@/lib/dashboard/new-dashboard-types";

interface PerformanceTrendChartProps {
  weeklyScores: WeekScore[];
  /** Optional score target (0–10). When omitted the goal line is hidden. */
  goal?: number;
}

export function PerformanceTrendChart({ weeklyScores, goal }: PerformanceTrendChartProps) {
  const data = weeklyScores.map((w, i) => ({
    week: i === weeklyScores.length - 1 ? "Today" : w.week,
    score: w.score !== null ? parseFloat((w.score / 10).toFixed(1)) : null,
  }));

  const hasData = data.some((d) => d.score !== null);

  return (
    <div className="flex h-full flex-col rounded-xl bg-white p-5 shadow-sm">
      <div className="mb-1 flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-700">Performance Trend</p>
        <p className="text-xs text-slate-400">Last 8 weeks</p>
      </div>

      {!hasData ? (
        <div className="flex flex-1 items-center justify-center text-sm text-slate-400">
          No performance data yet
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis
              dataKey="week"
              tick={{ fontSize: 10, fill: "#94a3b8" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[0, 10]}
              tick={{ fontSize: 10, fill: "#94a3b8" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                fontSize: 12,
                borderRadius: 8,
                border: "none",
                boxShadow: "0 2px 8px rgba(0,0,0,.1)",
              }}
              formatter={(value: number) => [`${value.toFixed(1)}/10`, "Score"]}
            />
            {goal !== undefined && (
              <ReferenceLine
                y={goal}
                stroke="#6366f1"
                strokeDasharray="4 2"
                label={{
                  value: `Goal: ${goal}`,
                  position: "right",
                  fontSize: 10,
                  fill: "#6366f1",
                }}
              />
            )}
            <Bar dataKey="score" fill="#0d9488" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
