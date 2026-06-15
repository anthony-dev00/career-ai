"use client";

import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from "recharts";

interface SectionData {
  section: string;
  score: number;
  improvement: number;
  trend: "up" | "down" | "stable";
}

interface SectionPerformanceRadarProps {
  data: SectionData[];
  height?: number;
  showComparison?: boolean;
}

export function SectionPerformanceRadar({
  data,
  height = 400,
  showComparison = false,
}: SectionPerformanceRadarProps) {
  // Transform data for radar chart
  const radarData = data.map((item) => ({
    subject: item.section.replace(/([A-Z])/g, " $1").trim(), // Add spaces before capitals
    current: item.score,
    potential: Math.min(100, item.score + Math.abs(item.improvement) * 2), // Potential score
    fullMark: 100,
  }));

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
          <PolarGrid gridType="polygon" stroke="#e0e7ff" />
          <PolarAngleAxis
            dataKey="subject"
            tick={{ fontSize: 11, fill: "#6b7280" }}
            className="text-xs"
          />
          <PolarRadiusAxis
            angle={90}
            domain={[0, 100]}
            tick={{ fontSize: 10, fill: "#9ca3af" }}
            tickCount={5}
          />

          <Radar
            name="Current Score"
            dataKey="current"
            stroke="#3b82f6"
            fill="#3b82f6"
            fillOpacity={0.3}
            strokeWidth={2}
            dot={{ fill: "#3b82f6", strokeWidth: 1, r: 4 }}
          />

          {showComparison && (
            <Radar
              name="Potential Score"
              dataKey="potential"
              stroke="#10b981"
              fill="#10b981"
              fillOpacity={0.1}
              strokeWidth={2}
              strokeDasharray="5 5"
              dot={{ fill: "#10b981", strokeWidth: 1, r: 3 }}
            />
          )}

          <Tooltip
            contentStyle={{
              backgroundColor: "#fff",
              border: "1px solid #e0e0e0",
              borderRadius: "8px",
              boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
            }}
            formatter={(value: number, name: string) => [`${value}/100`, name]}
          />

          <Legend
            verticalAlign="bottom"
            height={36}
            wrapperStyle={{ fontSize: 12 }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
