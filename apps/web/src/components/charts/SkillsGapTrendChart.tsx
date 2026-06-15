"use client";

import { useMemo, useId } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
type SkillGap = {
  skill_name: string;
  importance?: "low" | "medium" | "high" | "critical";
  suggestion?: string;
  examples?: string[];
};

interface SkillsGapTrendChartProps {
  data: SkillGap[];
  height?: number;
}

type PriorityLevel = NonNullable<SkillGap["importance"]>;

const PRIORITY_WEIGHTS: Record<PriorityLevel, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

const PRIORITY_COLORS: Record<PriorityLevel, string> = {
  low: "#10b981",
  medium: "#eab308",
  high: "#f97316",
  critical: "#ef4444",
};

interface ChartDatum {
  skill: string;
  priority: PriorityLevel;
  priorityLabel: string;
  priorityScore: number;
  suggestion: string;
  examplesCount: number;
}

export function SkillsGapTrendChart({
  data,
  height = 300,
}: SkillsGapTrendChartProps) {
  const gradientId = useId();

  const chartData: ChartDatum[] = useMemo(() => {
    if (!data || data.length === 0) return [];

    return data.map((item) => {
      const normalized = item.importance ?? "medium";
      const priority: PriorityLevel = PRIORITY_LABELS[normalized]
        ? normalized
        : "medium";

      return {
        skill: item.skill_name,
        priority: priority,
        priorityLabel: PRIORITY_LABELS[priority],
        priorityScore: PRIORITY_WEIGHTS[priority],
        suggestion: item.suggestion ?? "",
        examplesCount: item.examples?.length ?? 0,
      };
    });
  }, [data]);

  if (chartData.length === 0) {
    return (
      <div
        className="flex h-full items-center justify-center rounded-md border border-dashed border-muted"
        style={{ minHeight: height }}
      >
        <span className="text-sm text-muted-foreground">
          No skill gaps were identified in the latest analysis.
        </span>
      </div>
    );
  }

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <AreaChart
          data={chartData}
          margin={{
            top: 20,
            right: 30,
            left: 20,
            bottom: 20,
          }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8} />
              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.1} />
            </linearGradient>
          </defs>

          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />

          <XAxis
            dataKey="skill"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: "#666" }}
            interval={0}
            angle={-25}
            height={60}
            tickFormatter={(value: string) =>
              value.length > 16 ? `${value.slice(0, 13)}...` : value
            }
          />

          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: "#666" }}
            domain={[0, 4]}
            ticks={[1, 2, 3, 4]}
            tickFormatter={(value: number) => {
              const entry = Object.entries(PRIORITY_WEIGHTS).find(
                ([, score]) => score === value
              );
              return entry ? PRIORITY_LABELS[entry[0] as PriorityLevel] : value.toString();
            }}
            label={{
              value: "Priority Weight",
              angle: -90,
              position: "insideLeft",
              style: { textAnchor: "middle", fontSize: 12, fill: "#666" },
            }}
          />

          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const item = payload[0]?.payload as ChartDatum | undefined;
              if (!item) return null;

              return (
                <div
                  style={{
                    backgroundColor: "#fff",
                    border: "1px solid #e0e0e0",
                    borderRadius: "8px",
                    boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
                    padding: "10px 12px",
                    maxWidth: "240px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      marginBottom: "0.5rem",
                    }}
                  >
                    <span
                      style={{
                        display: "inline-block",
                        width: "10px",
                        height: "10px",
                        borderRadius: "9999px",
                        backgroundColor: PRIORITY_COLORS[item.priority],
                      }}
                    />
                    <span style={{ fontWeight: 600 }}>{item.skill}</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "#4b5563" }}>
                    <div>
                      Priority Level: <strong>{item.priorityLabel}</strong>
                    </div>
                    {item.examplesCount > 0 && (
                      <div>{item.examplesCount} supporting examples</div>
                    )}
                    <div style={{ marginTop: "0.5rem" }}>
                      <span style={{ fontWeight: 500 }}>Suggestion:</span>
                      <br />
                      {item.suggestion}
                    </div>
                  </div>
                </div>
              );
            }}
          />

          <Legend
            verticalAlign="top"
            height={32}
            formatter={() => "Skill Gap Priority"}
          />

          <Area
            type="monotone"
            dataKey="priorityScore"
            stroke="#3b82f6"
            fill={`url(#${gradientId})`}
            strokeWidth={2}
            name="Priority Weight"
            dot={{ r: 3, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
