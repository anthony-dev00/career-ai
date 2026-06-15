"use client";

import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { SkillScore } from "@/lib/dashboard/new-dashboard-types";

interface SkillsRadarChartProps {
  skillScores: SkillScore[];
  /** Optional cohort average (0–10). When omitted the reference line is hidden. */
  cohortAverage?: number;
}

export function SkillsRadarChart({ skillScores, cohortAverage }: SkillsRadarChartProps) {
  const data = skillScores.map((s) => ({
    skill: s.skill,
    you: s.score,
    ...(cohortAverage !== undefined ? { average: cohortAverage } : {}),
  }));

  return (
    <div className="flex h-full flex-col rounded-xl bg-white p-5 shadow-sm">
      <p className="mb-1 text-sm font-semibold text-slate-700">Skills Breakdown (Radar)</p>
      <ResponsiveContainer width="100%" height={220}>
        <RadarChart data={data} margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
          <PolarGrid stroke="#e2e8f0" />
          <PolarAngleAxis
            dataKey="skill"
            tick={{ fontSize: 11, fill: "#64748b" }}
          />
          <Radar
            name="You"
            dataKey="you"
            stroke="#6366f1"
            fill="#6366f1"
            fillOpacity={0.25}
            dot={{ r: 3 }}
          />
          {cohortAverage !== undefined && (
            <Radar
              name="Average Student"
              dataKey="average"
              stroke="#94a3b8"
              fill="none"
              strokeDasharray="4 2"
            />
          )}
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Tooltip
            contentStyle={{
              fontSize: 12,
              borderRadius: 8,
              border: "none",
              boxShadow: "0 2px 8px rgba(0,0,0,.1)",
            }}
            formatter={(value: number) => [`${(value as number).toFixed(1)}/10`]}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
