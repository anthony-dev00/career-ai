"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";
import type { WeekScore } from "@/lib/dashboard/new-dashboard-types";

interface InterviewTrendChartProps {
  weeklyScores: WeekScore[];
}

export function InterviewTrendChart({ weeklyScores }: InterviewTrendChartProps) {
  const data = weeklyScores.map((w) => ({
    week: w.week,
    score: w.score !== null ? w.score / 10 : null,
    confidence: w.confidence,
  }));

  const hasData = data.some((d) => d.score !== null);

  return (
    <div className="flex h-full flex-col rounded-xl bg-white p-5 shadow-sm">
      <div className="mb-1 flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-700">My Progress</p>
        <p className="text-xs text-slate-400">Last 8 weeks</p>
      </div>
      <p className="mb-4 text-xs text-slate-500">Interview Score Over Time</p>

      {!hasData ? (
        <div className="flex h-[180px] items-center justify-center text-sm text-slate-400">
          No interview data yet
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={180}>
          <LineChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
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
              contentStyle={{ fontSize: 12, borderRadius: 8, border: "none", boxShadow: "0 2px 8px rgba(0,0,0,.1)" }}
              formatter={(value: number, name: string) => [
                value?.toFixed(1),
                name === "score" ? "Interview Score" : "Confidence Level",
              ]}
            />
            <Legend
              wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
              formatter={(value) =>
                value === "score" ? "Interview Score" : "Confidence Level"
              }
            />
            <Line
              type="monotone"
              dataKey="score"
              stroke="#6366f1"
              strokeWidth={2}
              dot={{ r: 3, fill: "#6366f1" }}
              connectNulls
              name="score"
            />
            <Line
              type="monotone"
              dataKey="confidence"
              stroke="#a78bfa"
              strokeWidth={2}
              strokeDasharray="4 2"
              dot={{ r: 3, fill: "#a78bfa" }}
              connectNulls
              name="confidence"
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
