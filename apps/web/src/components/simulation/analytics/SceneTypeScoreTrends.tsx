"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type SceneTypeSeriesKey = "mcq" | "classify" | "call";

export interface SceneTypeTrendPoint {
  date: string;
  mcq?: number;
  classify?: number;
  call?: number;
}

const SERIES: Array<{
  key: SceneTypeSeriesKey;
  label: string;
  color: string;
}> = [
  { key: "mcq", label: "MCQ", color: "#6366f1" },
  { key: "classify", label: "Classify", color: "#14b8a6" },
  { key: "call", label: "Call", color: "#f97316" },
];

interface SceneTypeScoreTrendsProps {
  data: SceneTypeTrendPoint[];
}

export function SceneTypeScoreTrends({ data }: SceneTypeScoreTrendsProps) {
  if (!data.length) {
    return null;
  }

  return (
    <div className="h-60 w-full md:h-80">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 10, left: 0, right: 24, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: "#6b7280" }}
          />
          <YAxis
            domain={[0, 100]}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: "#6b7280" }}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 12,
              border: "1px solid #e5e7eb",
              boxShadow: "0px 8px 20px rgba(15, 23, 42, 0.08)",
            }}
            formatter={(value: number, name) => [
              `${value} / 100`,
              SERIES.find((series) => series.key === name)?.label ?? "Score",
            ]}
          />
          <Legend
            wrapperStyle={{ paddingTop: 16 }}
            formatter={(value) =>
              SERIES.find((series) => series.key === value)?.label ?? value
            }
          />
          {SERIES.map((series) => (
            <Line
              key={series.key}
              type="monotone"
              dataKey={series.key}
              stroke={series.color}
              strokeWidth={2}
              dot={{ stroke: series.color, strokeWidth: 2, fill: "#fff", r: 4 }}
              activeDot={{ r: 6, strokeWidth: 0, fill: series.color }}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
