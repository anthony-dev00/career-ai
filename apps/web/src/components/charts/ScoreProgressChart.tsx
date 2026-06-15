"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

interface ScoreData {
  date: string;
  score: number;
  issues: number;
  recommendations: number;
}

interface ScoreProgressChartProps {
  data: ScoreData[];
  height?: number;
  showMultipleLines?: boolean;
}

export function ScoreProgressChart({
  data,
  height = 300,
  showMultipleLines = false,
}: ScoreProgressChartProps) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <LineChart
          data={data}
          margin={{
            top: 20,
            right: 30,
            left: 20,
            bottom: 20,
          }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis
            dataKey="date"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: "#666" }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: "#666" }}
            domain={showMultipleLines ? [0, "dataMax"] : [0, 100]}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#fff",
              border: "1px solid #e0e0e0",
              borderRadius: "8px",
              boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
            }}
            formatter={(value: number, name: string) => [
              `${value}${name === "score" ? "/100" : ""}`,
              name === "score"
                ? "CV Score"
                : name === "issues"
                ? "Issues Count"
                : "Recommendations",
            ]}
          />
          {showMultipleLines && <Legend />}

          <Line
            type="monotone"
            dataKey="score"
            stroke="#3b82f6"
            strokeWidth={3}
            dot={{ fill: "#3b82f6", strokeWidth: 2, r: 6 }}
            activeDot={{ r: 8, stroke: "#3b82f6", strokeWidth: 2 }}
          />

          {showMultipleLines && (
            <>
              <Line
                type="monotone"
                dataKey="issues"
                stroke="#ef4444"
                strokeWidth={2}
                dot={{ fill: "#ef4444", strokeWidth: 2, r: 4 }}
                strokeDasharray="5 5"
              />
              <Line
                type="monotone"
                dataKey="recommendations"
                stroke="#8b5cf6"
                strokeWidth={2}
                dot={{ fill: "#8b5cf6", strokeWidth: 2, r: 4 }}
                strokeDasharray="3 3"
              />
            </>
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
