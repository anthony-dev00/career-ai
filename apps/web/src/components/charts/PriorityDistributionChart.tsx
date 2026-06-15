"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";

interface PriorityData {
  priority: string;
  count: number;
  percentage: number;
}

interface PriorityDistributionChartProps {
  data: PriorityData[];
  height?: number;
  horizontal?: boolean;
}

const getPriorityColor = (priority: string) => {
  switch (priority) {
    case "High":
    case "high":
      return "#ef4444";
    case "Medium":
      return "#eab308";
    case "Low":
    case "low":
      return "#10b981";
    default:
      return "#6b7280";
  }
};

export function PriorityDistributionChart({
  data,
  height = 300,
  horizontal = false,
}: PriorityDistributionChartProps) {
  const chartData = data.map((item) => ({
    ...item,
    fill: getPriorityColor(item.priority),
  }));

  const layout = horizontal ? "horizontal" : "vertical";
  const isVerticalBars = horizontal; // horizontal layout => vertical bars
  const xAxisType = isVerticalBars ? "category" : "number";
  const yAxisType = isVerticalBars ? "number" : "category";

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <BarChart
          data={chartData}
          margin={{
            top: 20,
            right: 30,
            left: 20,
            bottom: 20,
          }}
          layout={layout}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="#f0f0f0"
            horizontal={isVerticalBars}
            vertical={!isVerticalBars}
          />

          <XAxis
            type={xAxisType as "number" | "category"}
            dataKey={isVerticalBars ? "priority" : undefined}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: "#666" }}
          />

          <YAxis
            type={yAxisType as "number" | "category"}
            dataKey={!isVerticalBars ? "priority" : undefined}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: "#666" }}
            label={
              !isVerticalBars
                ? {
                    value: "Count",
                    angle: -90,
                    position: "insideLeft",
                    style: { textAnchor: "middle", fontSize: 12, fill: "#666" },
                  }
                : undefined
            }
          />

          <Tooltip
            contentStyle={{
              backgroundColor: "#fff",
              border: "1px solid #e0e0e0",
              borderRadius: "8px",
              boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
            }}
            formatter={(
              value: number,
              name: string,
              props: { payload?: PriorityData }
            ) => [
              `${value} issues (${props.payload?.percentage ?? 0}%)`,
              `${props.payload?.priority} Priority`,
            ]}
            labelStyle={{ color: "#374151", fontWeight: 500 }}
          />

          <Bar dataKey="count" radius={isVerticalBars ? [4, 4, 0, 0] : [0, 4, 4, 0]}>
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
