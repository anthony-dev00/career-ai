"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";

export interface SessionTypePerformancePoint {
  id: string;
  label: string;
  mcq: number | null;
  classify: number | null;
  call: number | null;
}

interface SessionTypePerformanceChartProps {
  data: SessionTypePerformancePoint[];
}

const SERIES = [
  { key: "mcq", label: "MCQ", color: "#6366f1" },
  { key: "classify", label: "Classify", color: "#0ea5e9" },
  { key: "call", label: "Call", color: "#f97316" },
] as const;

export function SessionTypePerformanceChart({
  data,
}: SessionTypePerformanceChartProps) {
  if (!data.length) {
    return null;
  }

  return (
    <div className="h-60 w-full md:h-80">
      <ResponsiveContainer>
        <BarChart
          data={data}
          margin={{ top: 10, left: 0, right: 24, bottom: 10 }}
          barCategoryGap={20}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: "#475569" }}
          />
          <YAxis
            domain={[0, 100]}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: "#475569" }}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 12,
              border: "1px solid #e2e8f0",
              boxShadow: "0px 8px 20px rgba(15, 23, 42, 0.08)",
            }}
            formatter={(value: ValueType, name: NameType) => {
              const resolvedName = typeof name === "string" ? name : `${name}`;
              if (typeof value !== "number") {
                return ["—", resolvedName];
              }
              return [`${Math.round(value)} / 100`, resolvedName];
            }}
            labelClassName="text-sm font-semibold text-slate-700"
          />
          <Legend
            wrapperStyle={{ paddingTop: 16 }}
            formatter={(value) =>
              SERIES.find((entry) => entry.key === value)?.label ?? value
            }
          />
          {SERIES.map((series) => (
            <Bar
              key={series.key}
              dataKey={series.key}
              name={series.label}
              radius={[6, 6, 0, 0]}
              fill={series.color}
              maxBarSize={24}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
