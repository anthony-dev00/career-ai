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

interface AnalysisTimeData {
  section: string;
  avgTime: number;
  complexity: "Low" | "Medium" | "High";
}

interface AnalysisTimeChartProps {
  data: AnalysisTimeData[];
  height?: number;
}

const COMPLEXITY_COLORS = {
  Low: "#10b981", // emerald-500
  Medium: "#eab308", // yellow-500
  High: "#ef4444", // red-500
};

export function AnalysisTimeChart({
  data,
  height = 300,
}: AnalysisTimeChartProps) {
  const chartData = data
    .map((item) => ({
      ...item,
      fill: COMPLEXITY_COLORS[item.complexity],
      name: item.section.replace(/([A-Z])/g, " $1").trim(),
    }))
    .sort((a, b) => b.avgTime - a.avgTime); // Sort by time descending

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <BarChart
          data={chartData}
          margin={{
            top: 20,
            right: 30,
            left: 80,
            bottom: 20,
          }}
          layout="horizontal"
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />

          <XAxis
            type="number"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: "#666" }}
            label={{
              value: "Average Time (minutes)",
              position: "insideBottom",
              offset: -10,
              style: { textAnchor: "middle", fontSize: 12, fill: "#666" },
            }}
          />

          <YAxis
            type="category"
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: "#666" }}
            width={75}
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
              props: { payload?: { section: string; complexity: string } }
            ) => [
              `${value} minutes`,
              `${props.payload?.section || ""} (${
                props.payload?.complexity || ""
              } Complexity)`,
            ]}
            labelStyle={{ color: "#374151", fontWeight: 500 }}
          />

          <Bar
            dataKey="avgTime"
            radius={[0, 4, 4, 0]}
            strokeWidth={1}
            stroke="#fff"
          >
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
