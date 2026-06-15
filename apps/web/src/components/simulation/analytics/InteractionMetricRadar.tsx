"use client";

import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

export interface InteractionMetricPoint {
  key: string;
  metric: string;
  score: number;
}

interface InteractionMetricRadarProps {
  data: InteractionMetricPoint[];
}

export function InteractionMetricRadar({ data }: InteractionMetricRadarProps) {
  if (!data.length) {
    return null;
  }

  return (
    <div className="h-60 w-full md:h-80">
      <ResponsiveContainer>
        <RadarChart data={data}>
          <PolarGrid stroke="#e2e8f0" />
          <PolarAngleAxis
            dataKey="metric"
            tick={{ fill: "#475569", fontSize: 12 }}
          />
          <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: "#94a3b8" }} />
          <Tooltip
            contentStyle={{
              borderRadius: 12,
              border: "1px solid #e2e8f0",
              boxShadow: "0px 8px 20px rgba(15, 23, 42, 0.08)",
            }}
            formatter={(value: number) => [`${Math.round(value)} / 100`, "Score"]}
          />
          <Radar
            name="Score"
            dataKey="score"
            stroke="#0f172a"
            fill="#0f172a"
            fillOpacity={0.2}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
