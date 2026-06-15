"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { X, TrendingUp, Minus, TrendingDown, GraduationCap, ArrowLeft } from "lucide-react";
import type { ValueType } from "recharts/types/component/DefaultTooltipContent";
import { Button, IconButton, View } from "@instructure/ui";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";

const BarChart = dynamic(
  () => import("recharts").then((m) => m.BarChart as unknown as React.ComponentType<Record<string, unknown>>),
  { ssr: false, loading: () => <View as="div" height="10rem" width="100%" background="secondary" borderRadius="medium" /> },
);
const Bar = dynamic(() => import("recharts").then((m) => m.Bar as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const XAxis = dynamic(() => import("recharts").then((m) => m.XAxis as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const YAxis = dynamic(() => import("recharts").then((m) => m.YAxis as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Tooltip = dynamic(() => import("recharts").then((m) => m.Tooltip as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const ResponsiveContainer = dynamic(() => import("recharts").then((m) => m.ResponsiveContainer as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Cell = dynamic(() => import("recharts").then((m) => m.Cell as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
import { cn } from "@/lib/utils";
import type { CareerSerialized } from "@/lib/career/types";

// ─── Seed-accurate JSON types ─────────────────────────────────────────────────


interface TexasSpecific {
  salaryAdjustment?: number;
  hotCities?: string[];
  majorEmployers?: string[];
  notes?: string;
}

// ─── Props ────────────────────────────────────────────────────────────────────

export interface CareerComparisonProps {
  careers: CareerSerialized[];
  onRemove: (careerId: string) => void;
  onBack: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parseJson<T>(value: unknown): T | null {
  if (value == null) return null;
  if (typeof value === "object") return value as T;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }
  return null;
}

function formatSalary(n: number | null | undefined): string {
  if (n == null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function getGrowthConfig(outlook: string | null) {
  if (!outlook) return { Icon: Minus, color: "text-muted-foreground" };
  const lower = outlook.toLowerCase();
  if (lower.includes("much faster") || lower.includes("faster"))
    return { Icon: TrendingUp, color: "text-emerald-600 dark:text-emerald-400" };
  if (lower.includes("decline") || lower.includes("slower"))
    return { Icon: TrendingDown, color: "text-red-600 dark:text-red-400" };
  return { Icon: Minus, color: "text-amber-600 dark:text-amber-400" };
}

// Short labels for the education mini-ladder
const EDUCATION_RUNGS_SHORT = ["HS", "App", "Cert", "AA", "BA", "MA", "PhD"] as const;

function getEducationIndex(typical: string | null): number {
  if (!typical) return -1;
  const lower = typical.toLowerCase();
  if (lower.includes("doctoral") || lower.includes("professional")) return 6;
  if (lower.includes("master")) return 5;
  if (lower.includes("bachelor")) return 4;
  if (lower.includes("associate")) return 3;
  if (lower.includes("certificate") || lower.includes("vocational")) return 2;
  if (lower.includes("apprenticeship")) return 1;
  return 0;
}

function getWinnerIds(
  careers: CareerSerialized[],
  getter: (c: CareerSerialized) => number | null,
): Set<string> {
  const values = careers.map((c) => getter(c) ?? -Infinity);
  const max = Math.max(...values);
  if (max === -Infinity) return new Set();
  return new Set(careers.filter((_, i) => values[i] === max).map((c) => c.id));
}

// ─── Salary comparison chart ──────────────────────────────────────────────────

function ComparisonSalaryChart({ careers }: { careers: CareerSerialized[] }) {
  const barColors = React.useMemo(
    () => ({
      high: "hsl(var(--primary))",
      low: "hsl(var(--primary) / 0.25)",
    }),
    [],
  );

  const data = careers
    .filter((c) => c.medianSalary != null)
    .map((c) => ({
      name: c.title.length > 22 ? c.title.slice(0, 20) + "…" : c.title,
      value: c.medianSalary!,
    }));

  if (data.length === 0) return null;

  const maxVal = Math.max(...data.map((d) => d.value));
  const chartHeight = Math.max(120, data.length * 52);

  return (
    <div style={{ height: chartHeight }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 64, left: 4, bottom: 0 }}
        >
          <XAxis
            type="number"
            tickFormatter={(v: number) => `$${Math.round(v / 1000)}K`}
            tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
            axisLine={false}
            tickLine={false}
            domain={[0, "dataMax"]}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={90}
            tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(v: ValueType) => [formatSalary(v as number), "Median Salary"]}
            contentStyle={{
              fontSize: 11,
              border: "1px solid hsl(var(--border))",
              borderRadius: 6,
              background: "hsl(var(--popover))",
              color: "hsl(var(--popover-foreground))",
            }}
            cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
          />
          <Bar
            dataKey="value"
            radius={[0, 4, 4, 0]}
            label={{
              position: "right",
              formatter: (v: number) => formatSalary(v),
              fontSize: 10,
              fill: "hsl(var(--muted-foreground))",
            }}
          >
            {data.map((d, i) => (
              <Cell
                key={i}
                fill={d.value === maxVal ? barColors.high : barColors.low}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─── Per-career column ────────────────────────────────────────────────────────

function CareerColumn({
  career,
  onRemove,
  isHighSalary,
  isHighGrowth,
  isLowestEdu,
}: {
  career: CareerSerialized;
  onRemove: () => void;
  isHighSalary: boolean;
  isHighGrowth: boolean;
  isLowestEdu: boolean;
}) {
  const { Icon: GrowthIcon, color: growthColor } = getGrowthConfig(career.growthOutlook);
  const eduIdx = getEducationIndex(career.educationTypical);
  const txData = parseJson<TexasSpecific>(career.texasSpecific);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 rounded-lg border bg-card p-3">
      {/* Title + remove */}
      <div className="flex items-start justify-between gap-1">
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">
            {career.title}
          </p>
          <p className="mt-0.5 line-clamp-1 text-[10px] text-muted-foreground">
            {career.cluster}
          </p>
        </div>
        <IconButton
          size="small"
          withBackground={false}
          withBorder={false}
          screenReaderLabel={`Remove ${career.title} from comparison`}
          onClick={onRemove}
        >
          <X className="h-3 w-3" />
        </IconButton>
      </div>

      <Separator className="opacity-50" />

      {/* Median salary */}
      <div>
        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          Median Salary
        </p>
        <p
          className={cn(
            "mt-1 text-base font-bold",
            isHighSalary ? "text-emerald-600 dark:text-emerald-400" : "text-foreground",
          )}
        >
          {formatSalary(career.medianSalary)}
        </p>
        {isHighSalary && (
          <p className="text-[10px] text-emerald-600 dark:text-emerald-400">★ Highest</p>
        )}
        {career.employment != null && (
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            {new Intl.NumberFormat("en-US").format(career.employment)} workers
          </p>
        )}
      </div>

      {/* Growth */}
      <div>
        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          Job Growth
        </p>
        <div className={cn("mt-1 flex items-center gap-1", growthColor)}>
          <GrowthIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="text-sm font-semibold">
            {career.growthPercent != null
              ? `${career.growthPercent > 0 ? "+" : ""}${career.growthPercent}%`
              : "—"}
          </span>
        </div>
        {career.growthOutlook && (
          <p className="mt-0.5 text-[10px] text-muted-foreground">{career.growthOutlook}</p>
        )}
        {isHighGrowth && (
          <p className={cn("text-[10px]", growthColor)}>★ Highest growth</p>
        )}
      </div>

      {/* Education */}
      <div>
        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          Education
        </p>
        <div className="mt-1 flex items-center gap-1.5">
          <GraduationCap
            className={cn(
              "h-3.5 w-3.5 shrink-0",
              isLowestEdu ? "text-primary" : "text-muted-foreground",
            )}
          />
          <p
            className={cn(
              "text-xs leading-snug",
              isLowestEdu ? "font-semibold text-foreground" : "text-foreground/80",
            )}
          >
            {career.educationTypical ?? "—"}
          </p>
        </div>
        {isLowestEdu && (
          <p className="mt-0.5 text-[10px] text-primary">★ Least required</p>
        )}
        {/* Mini ladder */}
        <div className="mt-2 flex gap-0.5">
          {EDUCATION_RUNGS_SHORT.map((label, i) => (
            <div
              key={label}
              title={label}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                i <= eduIdx ? "bg-primary" : "bg-muted",
              )}
            />
          ))}
        </div>
        <div className="mt-0.5 flex justify-between">
          <span className="text-[9px] text-muted-foreground/60">HS</span>
          <span className="text-[9px] text-muted-foreground/60">PhD</span>
        </div>
      </div>

      {/* Key skills */}
      {career.keySkills.length > 0 && (
        <div>
          <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Key Skills
          </p>
          <div className="flex flex-wrap gap-1">
            {career.keySkills.slice(0, 5).map((skill) => (
              <span
                key={skill}
                className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Texas salary */}
      {txData?.salaryAdjustment && career.medianSalary && (
        <div>
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            TX Est. Salary
          </p>
          <p className="mt-1 text-sm font-semibold text-foreground">
            {formatSalary(Math.round(career.medianSalary * txData.salaryAdjustment))}
          </p>
          {txData.hotCities && txData.hotCities.length > 0 && (
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              {txData.hotCities.join(", ")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function CareerComparison({ careers, onRemove, onBack }: CareerComparisonProps) {
  if (careers.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm font-medium text-foreground">No careers to compare</p>
        <p className="text-xs text-muted-foreground">
          Add careers using the Compare button on any career card.
        </p>
        <Button
          color="secondary"
          size="small"
          onClick={onBack}
          renderIcon={<ArrowLeft aria-hidden size={14} />}
        >
          Back to search
        </Button>
      </div>
    );
  }

  const salaryWinners = getWinnerIds(careers, (c) => c.medianSalary);
  const growthWinners = getWinnerIds(careers, (c) => c.growthPercent);

  // "winner" for education = lowest index (most accessible)
  const eduIndices = careers.map((c) => getEducationIndex(c.educationTypical));
  const validEduIndices = eduIndices.filter((i) => i >= 0);
  const minEdu = validEduIndices.length > 0 ? Math.min(...validEduIndices) : -1;
  const eduWinnerIds = new Set(
    careers.filter((_, i) => eduIndices[i] === minEdu && minEdu >= 0).map((c) => c.id),
  );

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center gap-2 p-4 pb-3">
        <IconButton
          size="small"
          withBackground={false}
          withBorder={false}
          screenReaderLabel="Back to search"
          onClick={onBack}
        >
          <ArrowLeft className="h-4 w-4" />
        </IconButton>
        <div>
          <h2 className="text-sm font-semibold text-foreground">Compare Careers</h2>
          <p className="text-[10px] text-muted-foreground">
            {careers.length} of 4 selected
          </p>
        </div>
      </div>

      <Separator />

      <ScrollArea className="flex-1">
        <div className="p-4">
          {/* Salary chart — spans all careers */}
          {careers.length >= 2 && (
            <div className="mb-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Salary Comparison
              </p>
              <ComparisonSalaryChart careers={careers} />
            </div>
          )}

          <Separator className="mb-4 opacity-50" />

          {/* Career columns
              Mobile: each column has a fixed min-width, horizontal scroll via ScrollArea
              Desktop (sm+): columns grow evenly side-by-side */}
          <div className="flex gap-3 pb-2 sm:pb-0">
            {careers.map((career) => (
              <div
                key={career.id}
                className="min-w-[220px] sm:min-w-0 sm:flex-1"
              >
                <CareerColumn
                  career={career}
                  onRemove={() => onRemove(career.id)}
                  isHighSalary={salaryWinners.has(career.id)}
                  isHighGrowth={growthWinners.has(career.id)}
                  isLowestEdu={eduWinnerIds.has(career.id)}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Horizontal scrollbar visible on mobile */}
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  );
}
