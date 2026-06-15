"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

export interface SimulationScoreTrendPoint {
  id: string;
  date: string;
  score: number;
  label: string;
}

interface SimulationScoreTrendProps {
  data: SimulationScoreTrendPoint[];
}

export function SimulationScoreTrend({ data }: SimulationScoreTrendProps) {
  if (!data.length) {
    return null;
  }

  return (
    <div className="h-56 w-full md:h-72">
      <ResponsiveContainer>
        <LineChart
          data={data}
          margin={{ top: 10, right: 24, left: 0, bottom: 10 }}
        >
          <defs>
            <linearGradient id="scoreGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.8} />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity={0.2} />
            </linearGradient>
          </defs>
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
            labelClassName="text-sm font-medium text-slate-700"
            formatter={(value: number, _name, entry) => {
              const payload = (entry as { payload?: SimulationScoreTrendPoint } | undefined)?.payload;
              return [
                `${value} / 100`,
                payload?.label ? payload.label : "Simulation score",
              ];
            }}
          />
          <Line
            type="monotone"
            dataKey="score"
            stroke="url(#scoreGradient)"
            strokeWidth={3}
            dot={{ stroke: "#0ea5e9", strokeWidth: 2, fill: "#fff", r: 5 }}
            activeDot={{ r: 7, strokeWidth: 0, fill: "#0ea5e9" }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
