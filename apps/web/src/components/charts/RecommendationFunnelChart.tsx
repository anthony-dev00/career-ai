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

interface RecommendationData {
  category: string;
  implemented: number;
  pending: number;
}

interface RecommendationFunnelChartProps {
  data: RecommendationData[];
  height?: number;
  showAsStack?: boolean;
}

export function RecommendationFunnelChart({
  data,
  height = 300,
  showAsStack = true,
}: RecommendationFunnelChartProps) {
  const chartData = data
    .map((item) => ({
      ...item,
      total: item.implemented + item.pending,
      name: item.category.replace(/([A-Z])/g, " $1").trim(),
    }))
    .sort((a, b) => b.implemented - a.implemented); // Sort by implementation rate

  const getImplementationColor = (implemented: number) => {
    const total = implemented + (100 - implemented);
    const rate = implemented / total;
    if (rate >= 0.8) return "#10b981"; // green-500
    if (rate >= 0.6) return "#3b82f6"; // blue-500
    if (rate >= 0.4) return "#eab308"; // yellow-500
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
            left: 120,
            bottom: 20,
          }}
          layout="horizontal"
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />

          <XAxis
            type="number"
            domain={[0, 100]}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: "#666" }}
            label={{
              value: "Implementation Progress (%)",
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
            width={115}
          />

          <Tooltip
            contentStyle={{
              backgroundColor: "#fff",
              border: "1px solid #e0e0e0",
              borderRadius: "8px",
              boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
            }}
            formatter={(value: number, name: string) => {
              if (name === "implemented") {
                return [`${value}% implemented`, "Completed"];
              }
              if (name === "pending") {
                return [`${value}% pending`, "Remaining"];
              }
              return [value, name];
            }}
            labelFormatter={(label: string) => `${label} Recommendations`}
          />

          {showAsStack && (
            <Legend
              verticalAlign="top"
              height={36}
              wrapperStyle={{ fontSize: 12 }}
            />
          )}

          {showAsStack ? (
            <>
              <Bar
                dataKey="implemented"
                stackId="implementation"
                name="Implemented"
                radius={[0, 0, 0, 0]}
              >
                {chartData.map((entry, index) => (
                  <Cell
                    key={`implemented-${index}`}
                    fill={getImplementationColor(entry.implemented)}
                  />
                ))}
              </Bar>
              <Bar
                dataKey="pending"
                stackId="implementation"
                fill="#e5e7eb"
                name="Pending"
                radius={[0, 4, 4, 0]}
              />
            </>
          ) : (
            <Bar
              dataKey="implemented"
              radius={[0, 4, 4, 0]}
              name="Implementation Rate"
            >
              {chartData.map((entry, index) => (
                <Cell
                  key={`single-${index}`}
                  fill={getImplementationColor(entry.implemented)}
                />
              ))}
            </Bar>
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
