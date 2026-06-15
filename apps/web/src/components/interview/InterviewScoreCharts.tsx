"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type TimelinePoint = {
  label: string;
  overall: number | null;
  createdAt?: string;
};

type RadarPoint = {
  metric: string;
  score: number | null;
};

interface InterviewScoreChartsProps {
  timeline: TimelinePoint[];
  radarData: RadarPoint[];
  showTimeline?: boolean;
  showRadar?: boolean;
}

export function InterviewScoreCharts({
  timeline,
  radarData,
  showTimeline = true,
  showRadar = true,
}: InterviewScoreChartsProps) {
  const timelineData = timeline.filter(
    (point) => typeof point.overall === "number"
  );
  const radarScores = radarData.filter(
    (point) => typeof point.score === "number"
  );

  if (!showTimeline && !showRadar) {
    return null;
  }

  return (
    <div className={`grid gap-4 ${showTimeline && showRadar ? "lg:grid-cols-2" : ""}`}>
      {showTimeline ? (
        <Card className="rounded-[16px] border border-white/60 bg-white/80 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-slate-900">
              Score trend by question
            </CardTitle>
          </CardHeader>
          <CardContent className="h-56 md:h-72">
            {timelineData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                Waiting scores…
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={timelineData}
                  margin={{ top: 10, right: 24, left: 0, bottom: 10 }}
                >
                  <defs>
                    <linearGradient
                      id="overallGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#6366F1" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="#A5B4FC" stopOpacity={0.2} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: "#64748b" }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: "#64748b" }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #e2e8f0",
                      boxShadow: "0px 10px 30px rgba(15, 23, 42, 0.12)",
                    }}
                    labelClassName="text-sm font-medium text-slate-700"
                    formatter={(value: number) => [`${value} / 100`, "Overall"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="overall"
                    stroke="#6366F1"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#overallGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      ) : null}

      {showRadar ? (
        <Card className="rounded-[16px] border border-white/60 bg-white/80 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-slate-900">
              Category averages
            </CardTitle>
          </CardHeader>
          <CardContent className="h-56 md:h-72">
            {radarScores.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                No category scores yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarScores}>
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis
                    dataKey="metric"
                    tick={{ fontSize: 11, fill: "#475569" }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #e2e8f0",
                      boxShadow: "0px 10px 30px rgba(15, 23, 42, 0.12)",
                    }}
                    formatter={(value: number) => [`${value} / 100`, "Average"]}
                  />
                  <Radar
                    dataKey="score"
                    stroke="#0ea5e9"
                    fill="#38bdf8"
                    fillOpacity={0.2}
                    strokeWidth={2}
                  />
                </RadarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
