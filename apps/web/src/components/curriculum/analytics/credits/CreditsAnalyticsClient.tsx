"use client";

import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, Coins, TrendingDown, TrendingUp, Wallet } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { CreditsAnalytics } from "@/lib/curriculum/analytics-queries";

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
  loading,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  sub?: string;
  loading?: boolean;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <>
            <p className="text-2xl font-semibold">{value}</p>
            {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function CreditsAnalyticsClient() {
  const [data, setData] = useState<CreditsAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/curriculum/manage/analytics/credits");
        if (res.status === 404) {
          if (!cancelled) setData(null);
          setLoading(false);
          return;
        }
        if (!res.ok) throw new Error("Failed to load credits data");
        const body = (await res.json()) as CreditsAnalytics;
        if (!cancelled) setData(body);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  if (error) {
    return (
      <div className="mt-8 flex items-center gap-2 text-sm text-destructive">
        <AlertTriangle className="h-4 w-4" />
        {error}
      </div>
    );
  }

  if (!loading && !data) {
    return (
      <div className="mt-8 text-sm text-muted-foreground">
        No credit pool found for this organization.
      </div>
    );
  }

  // Compute burn rate (avg daily spend over last 7 days)
  const last7 = data?.dailySpend.slice(-7) ?? [];
  const avgDailySpend =
    last7.length > 0
      ? Math.round(last7.reduce((s, d) => s + d.count, 0) / last7.length)
      : 0;
  const daysRemaining =
    data && avgDailySpend > 0
      ? Math.floor(data.creditsRemaining / avgDailySpend)
      : null;

  const spendData = (data?.dailySpend ?? []).map((b) => ({
    date: b.date.slice(5),
    credits: b.count,
  }));

  const usagePct =
    data && data.creditsTotal > 0
      ? Math.round((data.creditsUsed / data.creditsTotal) * 100)
      : 0;

  return (
    <div className="mt-6 space-y-6">
      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          icon={Wallet}
          label="Total Credits"
          value={data?.creditsTotal.toLocaleString() ?? "—"}
          loading={loading}
        />
        <KpiCard
          icon={TrendingDown}
          label="Credits Used"
          value={data?.creditsUsed.toLocaleString() ?? "—"}
          sub={`${usagePct}% of total`}
          loading={loading}
        />
        <KpiCard
          icon={Coins}
          label="Remaining"
          value={data?.creditsRemaining.toLocaleString() ?? "—"}
          sub={daysRemaining != null ? `~${daysRemaining} days at current rate` : undefined}
          loading={loading}
        />
        <KpiCard
          icon={TrendingUp}
          label="Avg Daily Spend"
          value={loading ? "—" : avgDailySpend.toLocaleString()}
          sub="Last 7 days"
          loading={loading}
        />
      </div>

      {/* Usage progress bar */}
      {data && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pool Usage</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between text-sm text-muted-foreground mb-1.5">
              <span>{data.creditsUsed.toLocaleString()} used</span>
              <span>{data.creditsTotal.toLocaleString()} total</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full transition-all ${usagePct > 90 ? "bg-red-500" : usagePct > 70 ? "bg-amber-500" : "bg-emerald-500"}`}
                style={{ width: `${Math.min(100, usagePct)}%` }}
              />
            </div>
            {data.bonusCredits > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                + {data.bonusCredits.toLocaleString()} bonus credits included
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Daily spend chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daily Credit Spend (Last 30 Days)</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-56 w-full" />
          ) : spendData.length === 0 ? (
            <p className="text-sm text-muted-foreground">No spend data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={spendData} margin={{ left: -10 }}>
                <defs>
                  <linearGradient id="credGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--chart-3))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--chart-3))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10 }}
                  interval={Math.max(1, Math.floor(spendData.length / 8))}
                />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => [v, "Credits Spent"]} />
                <Area
                  type="monotone"
                  dataKey="credits"
                  stroke="hsl(var(--chart-3))"
                  strokeWidth={2}
                  fill="url(#credGradient)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Burn rate projection */}
      {daysRemaining != null && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Burn Rate Projection</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-1">
              <p className="text-sm text-muted-foreground">
                At the current average of{" "}
                <span className="font-semibold text-foreground">
                  {avgDailySpend.toLocaleString()} credits/day
                </span>
                , remaining credits will last approximately:
              </p>
              <p className="text-3xl font-bold">
                {daysRemaining} {daysRemaining === 1 ? "day" : "days"}
              </p>
              <p className="text-xs text-muted-foreground">
                Based on the last 7 days of activity.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
