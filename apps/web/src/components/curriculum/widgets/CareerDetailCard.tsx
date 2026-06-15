"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  X,
  ExternalLink,
  TrendingUp,
  Minus,
  TrendingDown,
  GraduationCap,
  MapPin,
  Plus,
  Check,
  Building2,
} from "lucide-react";
import type { ValueType } from "recharts/types/component/DefaultTooltipContent";
import { Button, IconButton, Pill, View } from "@instructure/ui";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import type { CareerSerialized } from "@/lib/career/types";
import { SaveToMyPlan } from "@/components/curriculum/widgets/SaveToMyPlan";

const BarChart = dynamic(
  () => import("recharts").then((m) => m.BarChart as unknown as React.ComponentType<Record<string, unknown>>),
  { ssr: false, loading: () => <View as="div" height="10rem" width="100%" background="secondary" borderRadius="medium" /> },
);
const Bar = dynamic(() => import("recharts").then((m) => m.Bar as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const XAxis = dynamic(() => import("recharts").then((m) => m.XAxis as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Tooltip = dynamic(() => import("recharts").then((m) => m.Tooltip as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const ResponsiveContainer = dynamic(() => import("recharts").then((m) => m.ResponsiveContainer as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Cell = dynamic(() => import("recharts").then((m) => m.Cell as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const YAxis = dynamic(() => import("recharts").then((m) => m.YAxis as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });

// ─── Seed-accurate JSON types ─────────────────────────────────────────────────

interface SalaryRange {
  low?: number;
  high?: number;
  entry?: number;
  p75?: number;
  // fallback generic keys
  min?: number;
  max?: number;
  median?: number;
}

interface SkillImportanceItem {
  name: string;
  importance: number;
}

interface EducationDistItem {
  title: string;
  pct: number;
}

interface TexasSpecific {
  majorEmployers?: string[];
  hotCities?: string[];
  notes?: string;
  salaryAdjustment?: number;
}

interface EducationRequirements {
  minimum?: string;
  recommended?: string;
  helpful?: string;
}

// ─── Props ────────────────────────────────────────────────────────────────────

export interface CareerDetailCardProps {
  career: CareerSerialized;
  onClose: () => void;
  isInComparison?: boolean;
  onToggleComparison?: (career: CareerSerialized) => void;
  comparisonDisabled?: boolean;
  /** Set false to hide the Save to My Plan button (e.g. inside CareerComparison). Default: true */
  showSaveToPlan?: boolean;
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
  if (n == null) return "N/A";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function getGrowthConfig(outlook: string | null) {
  if (!outlook) return null;
  const lower = outlook.toLowerCase();
  if (lower.includes("much faster") || lower.includes("faster"))
    return {
      Icon: TrendingUp,
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-50 dark:bg-emerald-950/40",
      border: "border-emerald-200 dark:border-emerald-800",
    };
  if (lower.includes("decline") || lower.includes("slower"))
    return {
      Icon: TrendingDown,
      color: "text-red-600 dark:text-red-400",
      bg: "bg-red-50 dark:bg-red-950/40",
      border: "border-red-200 dark:border-red-800",
    };
  return {
    Icon: Minus,
    color: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-50 dark:bg-amber-950/40",
    border: "border-amber-200 dark:border-amber-800",
  };
}

// Education ladder — matches seed's educationTypical values
const EDUCATION_RUNGS = [
  "High school diploma or equivalent",
  "Apprenticeship",
  "Certificate or vocational training",
  "Associate's degree",
  "Bachelor's degree",
  "Master's degree",
  "Doctoral or professional degree",
] as const;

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

// ─── Sub-components ───────────────────────────────────────────────────────────

function eduShort(typical: string | null): string {
  if (!typical) return "—";
  const lower = typical.toLowerCase();
  if (lower.includes("doctoral") || lower.includes("professional")) return "Doctorate";
  if (lower.includes("master")) return "Master's";
  if (lower.includes("bachelor")) return "Bachelor's";
  if (lower.includes("associate")) return "Associate's";
  if (lower.includes("certificate") || lower.includes("vocational")) return "Certificate";
  if (lower.includes("apprenticeship")) return "Apprenticeship";
  return "High School";
}

function QuickStats({
  medianSalary,
  growthPercent,
  growthOutlook,
  educationTypical,
}: {
  medianSalary: number | null;
  growthPercent: number | null;
  growthOutlook: string | null;
  educationTypical: string | null;
}) {
  const growthConfig = getGrowthConfig(growthOutlook);
  const growthColor = growthConfig?.color ?? "text-foreground";

  return (
    <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border bg-border">
      <div className="flex flex-col items-center bg-background px-2 py-3 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Median Salary
        </p>
        <p className="mt-1 text-base font-bold leading-none text-foreground">
          {medianSalary != null ? formatSalary(medianSalary) : "—"}
        </p>
        <p className="mt-0.5 text-[10px] text-muted-foreground">per year</p>
      </div>
      <div className="flex flex-col items-center bg-background px-2 py-3 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Job Growth
        </p>
        <p className={cn("mt-1 text-base font-bold leading-none", growthColor)}>
          {growthPercent != null
            ? `${growthPercent > 0 ? "+" : ""}${growthPercent}%`
            : "—"}
        </p>
        <p className="mt-0.5 text-[10px] text-muted-foreground">10-yr outlook</p>
      </div>
      <div className="flex flex-col items-center bg-background px-2 py-3 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Education
        </p>
        <p className="mt-1 text-sm font-bold leading-none text-foreground">
          {eduShort(educationTypical)}
        </p>
        <p className="mt-0.5 text-[10px] text-muted-foreground">typical entry</p>
      </div>
    </div>
  );
}

function SalaryChart({
  salaryRange,
  medianSalary,
  texasAdjustment,
}: {
  salaryRange: SalaryRange | null;
  medianSalary: number | null;
  texasAdjustment?: number | null;
}) {
  const low = salaryRange?.low ?? salaryRange?.min;
  const high = salaryRange?.high ?? salaryRange?.max;
  const entry = salaryRange?.entry;
  const median = salaryRange?.median ?? medianSalary;
  const p75 = salaryRange?.p75;
  const txMedian =
    median && texasAdjustment ? Math.round(median * texasAdjustment) : null;

  const bars: { name: string; value: number; isMedian?: boolean; isTx?: boolean }[] = [];
  if (entry) bars.push({ name: "Entry", value: entry });
  if (low && low !== entry) bars.push({ name: "Low", value: low });
  if (median) bars.push({ name: "Median", value: median, isMedian: true });
  if (txMedian && txMedian !== median)
    bars.push({ name: "TX Median", value: txMedian, isTx: true });
  if (p75 && p75 !== median) bars.push({ name: "Senior (75th)", value: p75 });
  if (high) bars.push({ name: "High", value: high });

  if (bars.length === 0) return null;

  return (
    <div>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Salary Range
      </h3>
      <div className="h-40">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={bars}
            layout="vertical"
            margin={{ top: 0, right: 60, left: 4, bottom: 0 }}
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
              width={68}
              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(v: ValueType) => [formatSalary(v as number), "Salary"]}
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
              {bars.map((b, i) => (
                <Cell
                  key={i}
                  fill={
                    b.isTx
                      ? "hsl(var(--primary) / 0.45)"
                      : b.isMedian
                      ? "hsl(var(--primary))"
                      : "hsl(var(--primary) / 0.25)"
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
        <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
          <span className="inline-block h-2 w-3 rounded-sm bg-primary/25" />
          National
        </span>
        <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
          <span className="inline-block h-2 w-3 rounded-sm bg-primary" />
          Median
        </span>
        {txMedian && (
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <span className="inline-block h-2 w-3 rounded-sm bg-primary/45" />
            TX Median
          </span>
        )}
      </div>
    </div>
  );
}

function EducationPathway({
  educationTypical,
  educationRequirements,
}: {
  educationTypical: string | null;
  educationRequirements: EducationRequirements | null;
}) {
  const targetIdx = getEducationIndex(educationTypical);

  return (
    <div>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Education Pathway
      </h3>

      <div className="space-y-1.5">
        {EDUCATION_RUNGS.map((rung, i) => {
          const isTarget = i === targetIdx;
          const isBelow = i < targetIdx;
          return (
            <div key={rung} className="flex items-center gap-2.5">
              <div
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                  isTarget && "border-primary bg-primary text-primary-foreground",
                  isBelow && !isTarget && "border-primary/40 bg-primary/10 text-primary",
                  !isTarget && !isBelow && "border-border bg-muted/50 text-muted-foreground/40",
                )}
              >
                {isTarget ? (
                  <GraduationCap className="h-2.5 w-2.5" />
                ) : (
                  <span className="text-[9px] font-bold">{i + 1}</span>
                )}
              </div>
              <span
                className={cn(
                  "text-xs leading-snug",
                  isTarget && "font-semibold text-foreground",
                  isBelow && !isTarget && "text-foreground/70",
                  !isTarget && !isBelow && "text-muted-foreground/50",
                )}
              >
                {rung}
                {isTarget && (
                  <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                    Typical
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>

      {educationRequirements && (
        <div className="mt-3 space-y-1.5 rounded-lg border bg-muted/30 p-2.5">
          {educationRequirements.minimum && (
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Minimum: </span>
              {educationRequirements.minimum}
            </p>
          )}
          {educationRequirements.recommended && (
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Recommended: </span>
              {educationRequirements.recommended}
            </p>
          )}
          {educationRequirements.helpful && (
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Helpful: </span>
              {educationRequirements.helpful}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function SkillsImportanceChart({ skills }: { skills: SkillImportanceItem[] }) {
  const top = skills.slice(0, 8);
  return (
    <div>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Skill Importance
      </h3>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={top}
            layout="vertical"
            margin={{ top: 0, right: 40, left: 4, bottom: 0 }}
          >
            <XAxis
              type="number"
              domain={[0, 100]}
              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => `${v}`}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={110}
              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(v: ValueType) => [`${v}/100`, "Importance"]}
              contentStyle={{
                fontSize: 11,
                border: "1px solid hsl(var(--border))",
                borderRadius: 6,
                background: "hsl(var(--popover))",
                color: "hsl(var(--popover-foreground))",
              }}
              cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
            />
            <Bar dataKey="importance" radius={[0, 4, 4, 0]} fill="hsl(var(--primary) / 0.7)"
              label={{
                position: "right",
                formatter: (v: number) => `${v}`,
                fontSize: 10,
                fill: "hsl(var(--muted-foreground))",
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function EducationDistChart({ dist }: { dist: EducationDistItem[] }) {
  return (
    <div>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Workers by Education Level
      </h3>
      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={dist}
            layout="vertical"
            margin={{ top: 0, right: 40, left: 4, bottom: 0 }}
          >
            <XAxis
              type="number"
              domain={[0, 100]}
              tickFormatter={(v: number) => `${v}%`}
              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="title"
              width={110}
              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(v: ValueType) => [`${v}%`, "Workers"]}
              contentStyle={{
                fontSize: 11,
                border: "1px solid hsl(var(--border))",
                borderRadius: 6,
                background: "hsl(var(--popover))",
                color: "hsl(var(--popover-foreground))",
              }}
              cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
            />
            <Bar dataKey="pct" radius={[0, 4, 4, 0]} fill="hsl(var(--primary) / 0.5)"
              label={{
                position: "right",
                formatter: (v: number) => `${v}%`,
                fontSize: 10,
                fill: "hsl(var(--muted-foreground))",
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function GrowthOutlookBadge({
  outlook,
  percent,
}: {
  outlook: string | null;
  percent: number | null;
}) {
  const config = getGrowthConfig(outlook);
  if (!config) return null;
  const { Icon, color, bg, border } = config;

  return (
    <div className={cn("flex items-center gap-2 rounded-lg border p-3", bg, border)}>
      <Icon className={cn("h-4 w-4 shrink-0", color)} />
      <div>
        <p className={cn("text-xs font-semibold", color)}>
          {percent != null
            ? `${percent > 0 ? "+" : ""}${percent}% projected growth over 10 years`
            : outlook}
        </p>
        {outlook && percent != null && (
          <p className="text-[10px] text-muted-foreground">{outlook}</p>
        )}
      </div>
    </div>
  );
}

function TexasSection({ data }: { data: TexasSpecific }) {
  const hasContent =
    (data.hotCities && data.hotCities.length > 0) ||
    (data.majorEmployers && data.majorEmployers.length > 0) ||
    data.notes;
  if (!hasContent) return null;

  return (
    <div className="rounded-lg border bg-muted/30 p-3">
      <div className="mb-2.5 flex items-center gap-1.5">
        <MapPin className="h-3.5 w-3.5 text-primary" />
        <h3 className="text-xs font-semibold text-foreground">Texas Overview</h3>
      </div>

      <div className="space-y-2.5">
        {data.notes && (
          <p className="text-xs leading-relaxed text-muted-foreground">{data.notes}</p>
        )}

        {data.hotCities && data.hotCities.length > 0 && (
          <div>
            <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Hot cities
            </p>
            <div className="flex flex-wrap gap-1">
              {data.hotCities.map((city) => (
                <Pill key={city} color="info">
                  {city}
                </Pill>
              ))}
            </div>
          </div>
        )}

        {data.majorEmployers && data.majorEmployers.length > 0 && (
          <div>
            <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Major employers
            </p>
            <div className="flex flex-col gap-1">
              {data.majorEmployers.map((employer) => (
                <div key={employer} className="flex items-center gap-1.5">
                  <Building2 className="h-3 w-3 shrink-0 text-muted-foreground/60" />
                  <span className="text-xs text-foreground/80">{employer}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {data.salaryAdjustment && (
          <p className="text-[10px] text-muted-foreground">
            TX salary index:{" "}
            <span className="font-medium text-foreground">
              {Math.round(data.salaryAdjustment * 100)}% of national median
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export function CareerDetailCard({
  career,
  onClose,
  isInComparison = false,
  onToggleComparison,
  comparisonDisabled = false,
  showSaveToPlan = true,
}: CareerDetailCardProps) {
  const salaryRange = parseJson<SalaryRange>(career.salaryRange);
  const texasSpecific = parseJson<TexasSpecific>(career.texasSpecific);
  const educationRequirements = parseJson<EducationRequirements>(career.educationRequirements);
  const skillImportance = parseJson<SkillImportanceItem[]>(career.skillImportance);
  const educationDist = parseJson<EducationDistItem[]>(career.educationDist);

  const canAdd = onToggleComparison && (isInComparison || !comparisonDisabled);

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 p-4 pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-snug text-foreground">
            {career.title}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{career.cluster}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {showSaveToPlan && <SaveToMyPlan career={career} />}
          {onToggleComparison && (
            <Button
              color={isInComparison ? "primary" : "secondary"}
              size="small"
              onClick={() => onToggleComparison(career)}
              interaction={canAdd ? "enabled" : "disabled"}
              title={
                isInComparison
                  ? "Remove from comparison"
                  : comparisonDisabled
                  ? "Comparison full (max 4)"
                  : "Add to comparison"
              }
              renderIcon={
                isInComparison ? (
                  <Check aria-hidden size={12} />
                ) : (
                  <Plus aria-hidden size={12} />
                )
              }
            >
              {isInComparison ? "Comparing" : "Compare"}
            </Button>
          )}
          <IconButton
            size="small"
            withBackground={false}
            withBorder={false}
            screenReaderLabel="Close detail view"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </IconButton>
        </div>
      </div>

      <Separator />

      <ScrollArea className="flex-1">
        <div className="space-y-5 p-4">
          {/* Quick stats — BLS-style at-a-glance facts */}
          <QuickStats
            medianSalary={career.medianSalary}
            growthPercent={career.growthPercent}
            growthOutlook={career.growthOutlook}
            educationTypical={career.educationTypical}
          />
          {career.employment != null && (
            <p className="text-center text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">
                {new Intl.NumberFormat("en-US").format(career.employment)}
              </span>{" "}
              workers currently employed in this field (BLS)
            </p>
          )}

          {/* Description */}
          {career.description && (
            <p className="text-sm leading-relaxed text-foreground/80">
              {career.description}
            </p>
          )}

          {/* Growth outlook */}
          <GrowthOutlookBadge
            outlook={career.growthOutlook}
            percent={career.growthPercent}
          />

          {/* Salary chart */}
          <SalaryChart
            salaryRange={salaryRange}
            medianSalary={career.medianSalary}
            texasAdjustment={texasSpecific?.salaryAdjustment}
          />

          <Separator className="opacity-50" />

          {/* Education pathway */}
          <EducationPathway
            educationTypical={career.educationTypical}
            educationRequirements={educationRequirements}
          />
          {educationDist && educationDist.length >= 2 && (
            <EducationDistChart dist={educationDist} />
          )}

          <Separator className="opacity-50" />

          {/* Key skills — chart when importance data available, pills as fallback */}
          {skillImportance && skillImportance.length > 0 ? (
            <SkillsImportanceChart skills={skillImportance} />
          ) : career.keySkills.length > 0 ? (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Key Skills
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {career.keySkills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {/* Day in the life */}
          {career.dayInTheLife && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                A Day in the Life
              </h3>
              <p className="text-sm leading-relaxed text-foreground/80">
                {career.dayInTheLife}
              </p>
            </div>
          )}

          {/* Texas section */}
          {texasSpecific && <TexasSection data={texasSpecific} />}

          {/* O*NET link */}
          {career.onetCode && (
            <a
              href={`https://www.onetonline.org/link/summary/${career.onetCode}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <ExternalLink className="h-3 w-3" />
              View full profile on O*NET
            </a>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
