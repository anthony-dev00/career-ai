"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell,
} from "recharts";

interface IssueResolutionData {
  issue: string;
  frequency: number;
  resolved: number; // Percentage value between 0-100
  pending?: number;
}

interface IssueResolutionChartProps {
  data: IssueResolutionData[];
  height?: number;
  showProgress?: boolean;
}

export function IssueResolutionChart({
  data,
  height = 300,
  showProgress = true,
}: IssueResolutionChartProps) {
  const hasData = data && data.length > 0;

  if (!hasData) {
    return (
      <div
        className="flex h-full items-center justify-center rounded-md border border-dashed border-muted"
        style={{ minHeight: height }}
      >
        <span className="text-sm text-muted-foreground">
          Resolution insights will appear once issues are detected.
        </span>
      </div>
    );
  }

  const chartData = data.map((item) => {
    const boundedResolved = Math.max(0, Math.min(100, Math.round(item.resolved)));
    return {
      ...item,
      resolved: boundedResolved,
      pending: Math.max(0, 100 - boundedResolved),
      issueLabel: item.issue,
      name:
        item.issue.length > 28
          ? `${item.issue.substring(0, 25)}…`
          : item.issue,
    };
  });

  const getBarColor = (resolved: number) => {
    if (resolved >= 80) return "#10b981"; // green-500
    if (resolved >= 50) return "#eab308"; // yellow-500
    return "#ef4444"; // red-500
  };

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <BarChart
          data={chartData}
          margin={{
            top: 20,
            right: 30,
            left: 20,
            bottom: 60,
          }}
          layout="vertical"
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />

          <XAxis
            type="number"
            domain={[0, 100]}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: "#666" }}
            label={{
              value: "Resolution Coverage (%)",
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
            tick={{ fontSize: 10, fill: "#666" }}
            width={140}
          />

          <Tooltip
            contentStyle={{
              backgroundColor: "#fff",
              border: "1px solid #e0e0e0",
              borderRadius: "8px",
              boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
            }}
            formatter={(value: number, name: string) => {
              if (name === "resolved") {
                return [`${value}% resolved`, "Progress"];
              }
              if (name === "pending") {
                return [`${value}% pending`, "Remaining"];
              }
              if (name === "frequency") {
                return [`${value} issues`, "Occurrences"];
              }
              return [value, name];
            }}
            labelFormatter={(
              label: string,
              payload: readonly { payload?: typeof chartData[number] }[]
            ) => {
              if (payload && payload.length > 0) {
                const entry = payload[0]?.payload;
                return `${entry?.issueLabel ?? label} (${entry?.frequency ?? 0} issues)`;
              }
              return label;
            }}
          />

          {showProgress && (
            <Legend
              verticalAlign="top"
              height={36}
              wrapperStyle={{ fontSize: 12 }}
            />
          )}

          {showProgress ? (
            <>
              <Bar
                dataKey="resolved"
                stackId="progress"
                fill="#10b981"
                name="Resolved"
                radius={[0, 0, 0, 0]}
              />
              <Bar
                dataKey="pending"
                stackId="progress"
                fill="#f3f4f6"
                name="Pending"
                radius={[0, 4, 4, 0]}
              />
            </>
          ) : (
            <Bar dataKey="resolved" radius={[0, 4, 4, 0]}>
              {chartData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={getBarColor(entry.resolved)}
                />
              ))}
            </Bar>
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
