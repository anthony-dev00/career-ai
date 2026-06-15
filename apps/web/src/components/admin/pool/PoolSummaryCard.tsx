"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarIcon, CoinsIcon, PlusCircleIcon, SlidersHorizontalIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";

type PoolData = {
  billingModel: string;
  pool: {
    id: string;
    creditsTotal: number;
    bonusCredits: number;
    remaining: number;
    remainingPercent: number;
    consumed: number;
    netAdjustments: number;
    effectiveBudget: number;
    overdraftPolicy: "SOFT" | "HARD";
    contractStart: string | null;
    contractEnd: string | null;
    daysRemaining: number | null;
    burnRate: {
      avgDailyConsumption: number;
      daysUntilExhaustion: number | null;
      projectedExhaustionDate: string | null;
    };
  } | null;
};

interface PoolSummaryCardProps {
  orgId: string;
  onTopUp: () => void;
  onAdjust: () => void;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function PoolSummaryCard({ orgId, onTopUp, onAdjust }: PoolSummaryCardProps) {
  const query = useQuery<PoolData>({
    queryKey: adminQueryKeys.organizations.pool.summary(orgId),
    queryFn: async () => {
      const res = await fetch(`/api/admin/organizations/${orgId}/pool`);
      if (!res.ok) throw new Error("Failed to load pool status.");
      return res.json() as Promise<PoolData>;
    },
    staleTime: 30_000,
  });

  if (query.isPending) {
    return (
      <Card className="rounded-xl border border-border bg-white shadow-sm">
        <CardHeader>
          <CardTitle>Pool Status</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-3 w-full rounded-full" />
          <Skeleton className="h-4 w-48" />
          <div className="grid grid-cols-3 gap-4">
            <Skeleton className="h-12 rounded-lg" />
            <Skeleton className="h-12 rounded-lg" />
            <Skeleton className="h-12 rounded-lg" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (query.isError || !query.data?.pool) {
    return (
      <Card className="rounded-xl border border-border bg-white shadow-sm">
        <CardHeader>
          <CardTitle>Pool Status</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            {query.isError
              ? "Unable to load pool status."
              : "No credit pool configured for this organization."}
          </p>
        </CardContent>
      </Card>
    );
  }

  const { pool } = query.data;
  const isOverage = pool.remaining < 0;
  const consumedPercent = isOverage
    ? 100
    : pool.effectiveBudget > 0
      ? Math.min(100, Math.round((pool.consumed / pool.effectiveBudget) * 100))
      : 0;

  const barColor = isOverage
    ? "bg-destructive"
    : consumedPercent >= 90
      ? "bg-destructive"
      : consumedPercent >= 70
        ? "bg-amber-500"
        : "bg-primary";

  return (
    <Card className="rounded-xl border border-border bg-white shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle>Credit Pool</CardTitle>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={onAdjust}>
            <SlidersHorizontalIcon className="mr-1.5 size-4" />
            Adjust
          </Button>
          <Button size="sm" onClick={onTopUp}>
            <PlusCircleIcon className="mr-1.5 size-4" />
            Top Up
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Progress bar — shows consumption, grows as credits are used */}
        <div className="space-y-2">
          <div className="h-3 w-full overflow-hidden rounded-full bg-secondary/30">
            <div
              className={`h-full rounded-full transition-all ${barColor}`}
              style={{ width: `${consumedPercent}%` }}
            />
          </div>
          {isOverage ? (
            <p className="text-sm font-medium text-destructive">
              {Math.abs(pool.remaining).toLocaleString()} credits in overage
            </p>
          ) : (
            <p className="text-sm font-medium text-foreground">
              {pool.remaining.toLocaleString()} of{" "}
              {pool.effectiveBudget.toLocaleString()} credits available
            </p>
          )}
          {pool.consumed > 0 && (
            <p className="text-xs text-muted-foreground">
              {pool.consumed.toLocaleString()} consumed by members this period
            </p>
          )}
        </div>

        {/* Stats row — 3 or 4 columns depending on whether adjustments exist */}
        <div
          className={`grid gap-3 ${pool.netAdjustments !== 0 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}
        >
          <div className="rounded-lg border border-border bg-secondary/30 p-3">
            <p className="text-xs text-muted-foreground">Contract Budget</p>
            <p className="mt-0.5 text-base font-semibold text-foreground">
              {pool.creditsTotal.toLocaleString()}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Total for contract term
            </p>
          </div>
          <div className="rounded-lg border border-border bg-secondary/30 p-3">
            <p className="text-xs text-muted-foreground">Bonus Credits</p>
            <p className="mt-0.5 text-base font-semibold text-foreground">
              {pool.bonusCredits.toLocaleString()}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              One-time top-ups
            </p>
          </div>
          {pool.netAdjustments !== 0 && (
            <div className="rounded-lg border border-border bg-secondary/30 p-3">
              <p className="text-xs text-muted-foreground">
                Adjustments
              </p>
              <p
                className={`mt-0.5 text-base font-semibold ${pool.netAdjustments > 0 ? "text-emerald-600" : "text-destructive"}`}
              >
                {pool.netAdjustments > 0 ? "+" : ""}
                {pool.netAdjustments.toLocaleString()}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Manual changes this period
              </p>
            </div>
          )}
          <div className="rounded-lg border border-border bg-secondary/30 p-3">
            <p className="text-xs text-muted-foreground">Available</p>
            <p className="mt-0.5 text-base font-semibold text-foreground">
              {pool.remaining.toLocaleString()}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Credits remaining
            </p>
          </div>
        </div>

        {/* Overdraft policy + contract info */}
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <CoinsIcon className="size-3.5" />
            {pool.overdraftPolicy === "SOFT" ? "Soft Allow" : "Hard Block"}
          </span>

          {pool.contractStart && pool.contractEnd && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarIcon className="size-3.5" />
              {formatDate(pool.contractStart)} → {formatDate(pool.contractEnd)}
              {pool.daysRemaining !== null && ` (${pool.daysRemaining}d remaining)`}
            </span>
          )}
        </div>

        {/* Burn rate projection */}
        {pool.burnRate.projectedExhaustionDate && (
          <p className="text-xs text-muted-foreground">
            At current pace, pool exhausts ~{formatDate(pool.burnRate.projectedExhaustionDate)}
            {pool.burnRate.daysUntilExhaustion !== null && pool.daysRemaining !== null && pool.burnRate.daysUntilExhaustion < pool.daysRemaining && (
              <span className="font-medium text-amber-600">
                {" "}({pool.daysRemaining - pool.burnRate.daysUntilExhaustion}d before contract end)
              </span>
            )}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
