"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrophyIcon } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";

type DailySpend = { date: string; credits: number; runs: number };
type FeatureDist = { feature: string; credits: number; runs: number; percent: number };
type TopUser = { name: string | null; credits: number; runs: number };

type AnalyticsResponse = {
  dailySpend: DailySpend[];
  featureDistribution: FeatureDist[];
  topUsers: TopUser[];
};

// Hex constants for recharts props — Tailwind classes are not valid here.
const CHART_PRIMARY = "#1e3a8a";
const CHART_TICK = "#64748b";

// Short date label for X axis ticks: "Mar 5"
function shortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

interface PoolAnalyticsTabProps {
  orgId: string;
}

export function PoolAnalyticsTab({ orgId }: PoolAnalyticsTabProps) {
  const query = useQuery<AnalyticsResponse>({
    queryKey: adminQueryKeys.organizations.pool.analytics(orgId),
    queryFn: async () => {
      const res = await fetch(`/api/admin/organizations/${orgId}/pool/analytics`);
      if (!res.ok) throw new Error("Failed to load analytics.");
      return res.json() as Promise<AnalyticsResponse>;
    },
    staleTime: 60_000,
  });

  if (query.isPending) {
    return (
      <div className="space-y-4 pt-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-52 w-full rounded-xl" />
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <p className="pt-4 text-sm text-muted-foreground">Unable to load analytics data.</p>
    );
  }

  const { dailySpend, featureDistribution, topUsers } = query.data;
  const maxFeatureCredits = Math.max(...featureDistribution.map((f) => f.credits), 1);

  return (
    <div className="space-y-8 pt-4">
      {/* Daily spend bar chart */}
      <section>
        <h3 className="mb-3 text-sm font-semibold text-foreground">Daily spend (current period)</h3>
        {dailySpend.length === 0 ? (
          <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border bg-secondary/30 text-sm text-muted-foreground">
            No spend data yet.
          </div>
        ) : (
          <div className="h-52 rounded-xl border border-border bg-white p-4 shadow-sm">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dailySpend.map((d) => ({ ...d, label: shortDate(d.date) }))}
                margin={{ top: 4, right: 8, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: CHART_TICK, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: CHART_TICK, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  domain={[0, "auto"]}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#ffffff",
                    border: "1px solid rgba(148,163,184,0.3)",
                    borderRadius: "0.75rem",
                    boxShadow: "0 10px 30px rgba(15,23,42,0.08)",
                    padding: "0.75rem 0.85rem",
                  }}
                  formatter={(value) => [
                    `${typeof value === "number" ? value.toLocaleString() : value} credits`,
                    "Spend",
                  ]}
                />
                <Bar dataKey="credits" fill={CHART_PRIMARY} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Feature distribution */}
      <section>
        <h3 className="mb-3 text-sm font-semibold text-foreground">Feature distribution</h3>
        {featureDistribution.length === 0 ? (
          <div className="flex h-20 items-center justify-center rounded-xl border border-dashed border-border bg-secondary/30 text-sm text-muted-foreground">
            No feature data yet.
          </div>
        ) : (
          <div className="space-y-3 rounded-xl border border-border bg-white p-4 shadow-sm">
            {featureDistribution.map((item) => {
              const widthPercent = Math.min(100, (item.credits / maxFeatureCredits) * 100);
              return (
                <div key={item.feature} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-foreground">{item.feature}</span>
                    <span className="text-muted-foreground">
                      {item.credits.toLocaleString()} cr &middot; {item.runs} runs &middot; {item.percent}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary/30">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${widthPercent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h3 className="mb-3 text-sm font-semibold text-foreground">Top users</h3>
        {topUsers.length === 0 ? (
          <div className="flex h-20 items-center justify-center rounded-xl border border-dashed border-border bg-secondary/30 text-sm text-muted-foreground">
            No user activity yet.
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-white shadow-sm">
            {topUsers.map((user, index) => {
              const widthPercent = Math.min(
                100,
                (user.credits / (topUsers[0]?.credits ?? 1)) * 100,
              );
              return (
                <div
                  key={index}
                  className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-0"
                >
                  <span className="flex size-6 shrink-0 items-center justify-center text-xs font-bold text-muted-foreground">
                    {index === 0 ? (
                      <TrophyIcon className="size-4 text-primary" />
                    ) : (
                      `${index + 1}`
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {user.name ?? "Unknown"}
                    </p>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-secondary/30">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${widthPercent}%` }}
                      />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-medium text-foreground tabular-nums">
                      {user.credits.toLocaleString()}
                    </p>
                    <p className="text-xs text-muted-foreground">{user.runs} runs</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
