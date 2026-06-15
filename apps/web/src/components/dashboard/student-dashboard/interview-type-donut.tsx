"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { InterviewTypeStat } from "@/lib/dashboard/new-dashboard-types";

interface InterviewTypeDonutProps {
  typeStats: InterviewTypeStat[];
  avgScore: number | null;
}

export function InterviewTypeDonut({ typeStats, avgScore }: InterviewTypeDonutProps) {
  const displayScore =
    avgScore !== null ? (avgScore / 10).toFixed(1) : "—";

  const hasData = typeStats.some((t) => t.pct > 0);

  const placeholderData = [{ type: "No data", pct: 100, color: "#e2e8f0", avgScore: 0 }];
  const chartData = hasData ? typeStats.filter((t) => t.pct > 0) : placeholderData;

  return (
    <div className="flex h-full flex-col rounded-xl bg-white p-5 shadow-sm">
      <div className="mb-1 flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-700">Interview Score by Type</p>
        <p className="text-xs text-slate-400">Last 30 days</p>
      </div>

      <div className="mt-2 flex items-center gap-6">
        {/* Donut */}
        <div className="relative shrink-0">
          <ResponsiveContainer width={140} height={140}>
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={44}
                outerRadius={66}
                dataKey="pct"
                startAngle={90}
                endAngle={-270}
                paddingAngle={2}
              >
                {chartData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ fontSize: 11, borderRadius: 8, border: "none", boxShadow: "0 2px 8px rgba(0,0,0,.1)" }}
                formatter={(value: number, _name: string, props) => [
                  `${value}%`,
                  props.payload.type,
                ]}
              />
            </PieChart>
          </ResponsiveContainer>
          {/* Center label */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold text-slate-800">{displayScore}</span>
            <span className="text-[10px] text-slate-400">Average</span>
          </div>
        </div>

        {/* Legend */}
        <div className="space-y-2">
          {typeStats.map((t) => (
            <div key={t.type} className="flex items-center gap-2">
              <div
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: t.color }}
              />
              <span className="text-xs text-slate-600">{t.type}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
