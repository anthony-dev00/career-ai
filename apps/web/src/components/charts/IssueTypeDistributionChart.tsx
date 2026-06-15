"use client";

import { PieChart, Pie, Tooltip, Legend } from "recharts";
import { ChartContainer } from "./ChartContainer";
import { PieSlice } from "./PieSlice";
import { ChartLabel } from "./ChartLabel";
import { ChartTooltip } from "./ChartTooltip";
import { ChartLegend } from "./ChartLegend";

interface IssueTypeData {
  type: string;
  count: number;
  percentage: number;
  color?: string;
}

interface IssueTypeDistributionChartProps {
  data: IssueTypeData[];
  height?: number;
  showLabels?: boolean;
  innerRadius?: number;
}

const COLORS = [
  "#ef4444", // red-500
  "#f97316", // orange-500
  "#eab308", // yellow-500
  "#3b82f6", // blue-500
  "#8b5cf6", // purple-500
  "#10b981", // emerald-500
];

export function IssueTypeDistributionChart({
  data,
  height = 300,
  showLabels = true,
  innerRadius = 0,
}: IssueTypeDistributionChartProps) {
  const hasData = data && data.length > 0;
  const fallback = [
    { type: "No issues found", count: 1, percentage: 100, color: "#e5e7eb" },
  ];

  const source = hasData ? data : fallback;
  const total = source.reduce((sum, item) => sum + (item.count || 0), 0);

  const chartData = source.map((item, index) => {
    const color = item.color || COLORS[index % COLORS.length];
    const percentage = total > 0 ? Math.round((item.count / total) * 100) : 0;

    return {
      ...item,
      fill: color,
      percentage: item.percentage ?? percentage,
    };
  });

  type PieLabelProps = {
    cx: number;
    cy: number;
    midAngle: number;
    innerRadius: number;
    outerRadius: number;
    percent: number;
  };

  const renderCustomLabel = (props: PieLabelProps) => (
    <ChartLabel {...props} showLabels={showLabels && hasData} />
  );

  return (
    <ChartContainer height={height}>
      <PieChart>
        <Pie
          data={chartData}
          cx="50%"
          cy="50%"
          labelLine={false}
          label={renderCustomLabel}
          outerRadius={Math.min(120, height / 2 - 16)}
          innerRadius={innerRadius}
          fill="#8884d8"
          dataKey="count"
          paddingAngle={chartData.length > 1 ? 2 : 0}
          isAnimationActive={hasData}
        >
          <PieSlice data={chartData} />
        </Pie>
        <Tooltip content={<ChartTooltip />} />
        <Legend
          verticalAlign="bottom"
          height={36}
          formatter={(value, entry) => (
            <ChartLegend
              entry={{
                color: entry?.color || "#000",
                payload: {
                  type:
                    (entry?.payload as IssueTypeData | undefined)?.type || value,
                },
              }}
            />
          )}
        />
      </PieChart>
    </ChartContainer>
  );
}
