"use client";

import * as React from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type FeatureUsageDatum = {
  label: string;
  used: number;
  runs: number;
};

type TimelineDatum = {
  label: string;
  cumulative: number;
  tokens: number;
};

function ChartCard({
  title,
  description,
  meta,
  children,
}: {
  title: string;
  description?: string;
  meta?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[12px] border border-white/50 bg-white/60 backdrop-blur-[15px]">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-0">
        <div>
          <p className="text-lg font-semibold tracking-tight text-slate-900">
            {title}
          </p>
          {description ? (
            <p className="text-sm text-slate-600">{description}</p>
          ) : null}
        </div>
        {meta ? (
          <div className="text-xs font-semibold text-slate-600">{meta}</div>
        ) : null}
      </div>
      <div className="h-px w-full bg-slate-200/60 mt-4" />
      <div className="flex-1 p-5">{children}</div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-[12px] border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-sm text-slate-500">
      {message}
    </div>
  );
}

/**
 * Usage by Feature - Area/Timeline Chart (Left side in Figma)
 * Shows cumulative usage over time with gradient fill
 */
export function FeatureUsageChart({
  data,
  summary,
}: {
  data: TimelineDatum[];
  summary?: React.ReactNode;
}) {
  const gradientId = React.useId().replace(/:/g, "");

  if (!data.length) {
    return (
      <ChartCard
        title="Usage by Feature"
        description="See which tools you've used the most"
        meta={summary}
      >
        <EmptyState message="No runs have consumed Thorne Tokens in this period." />
      </ChartCard>
    );
  }

  return (
    <ChartCard
      title="Usage by Feature"
      description="See which tools you've used the most"
      meta={summary}
    >
      <div className="h-[180px] md:h-[213px]">
        <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 12, right: 12, left: 0, bottom: 4 }}
        >
          <defs>
            <linearGradient
              id={`area-${gradientId}`}
              x1="0"
              x2="0"
              y1="0"
              y2="1"
            >
              <stop offset="0%" stopColor="#335dd3" stopOpacity={0.4} />
              <stop offset="100%" stopColor="#335dd3" stopOpacity={0.05} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
          <XAxis
            dataKey="label"
            tick={{ fill: "#334155", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "#1e293b", fontSize: 14 }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
            domain={[0, "auto"]}
          />
          <Tooltip
            cursor={{ stroke: "#335dd3", strokeWidth: 1.5 }}
            contentStyle={{
              backgroundColor: "#ffffff",
              border: "1px solid rgba(148,163,184,0.3)",
              borderRadius: "0.75rem",
              boxShadow: "0 10px 30px rgba(15,23,42,0.08)",
              padding: "0.75rem 0.85rem",
            }}
            formatter={(value: number) => [`${value} TT`, "Cumulative"]}
          />
          <Area
            type="monotone"
            dataKey="cumulative"
            name="Cumulative spend"
            stroke="#335dd3"
            strokeWidth={2.5}
            fill={`url(#area-${gradientId})`}
            activeDot={{ r: 5, stroke: "#335dd3", strokeWidth: 2 }}
          />
        </ComposedChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

/**
 * Spend over time - Horizontal Bar Chart (Right side in Figma)
 * Shows horizontal bars per feature with gradient fills
 */
export function UsageTimelineChart({
  data,
  summary,
}: {
  data: FeatureUsageDatum[];
  summary?: React.ReactNode;
}) {
  if (!data.length) {
    return (
      <ChartCard
        title="Spend over time"
        description="Track how your usage changes over time"
        meta={summary}
      >
        <EmptyState message="We will chart spend here once runs start consuming tokens." />
      </ChartCard>
    );
  }

  // Calculate max for scale
  const maxTokens = Math.max(...data.map((d) => d.used), 1);
  const scaleMax = Math.ceil(maxTokens / 25) * 25 || 100;

  return (
    <ChartCard
      title="Spend over time"
      description="Track how your usage changes over time"
      meta={summary}
    >
      <div className="flex flex-col gap-4">
        {/* Scale labels */}
        <div className="flex items-center justify-between text-sm text-slate-500">
          <span>0</span>
          <span>{Math.round(scaleMax * 0.25)}</span>
          <span>{Math.round(scaleMax * 0.5)}</span>
          <span>{Math.round(scaleMax * 0.75)}</span>
          <span>{scaleMax}</span>
        </div>

        {/* Horizontal bars */}
        <div className="flex flex-col gap-3.5">
          {data.map((item) => {
            const widthPercent = Math.min(100, (item.used / scaleMax) * 100);
            return (
              <div key={item.label} className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-700">{item.label}</span>
                  <span className="text-[#335dd3] font-medium">
                    {item.used} TT
                  </span>
                </div>
                <div className="h-3 w-full rounded bg-[#e4e7fb]">
                  <div
                    className="h-full rounded bg-linear-to-r from-[#1e3a8a] to-[#335dd3]"
                    style={{ width: `${widthPercent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ChartCard>
  );
}
