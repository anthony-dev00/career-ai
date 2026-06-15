"use client";

import * as React from "react";
import { PlusCircle, Trash2, DollarSign, MapPin } from "lucide-react";
import dynamic from "next/dynamic";
import type { ValueType } from "recharts/types/component/DefaultTooltipContent";
import { ChartSection } from "./ChartSection";

const BarChart = dynamic(() => import("recharts").then((m) => m.BarChart as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Bar = dynamic(() => import("recharts").then((m) => m.Bar as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const XAxis = dynamic(() => import("recharts").then((m) => m.XAxis as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const YAxis = dynamic(() => import("recharts").then((m) => m.YAxis as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Tooltip = dynamic(() => import("recharts").then((m) => m.Tooltip as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const ResponsiveContainer = dynamic(() => import("recharts").then((m) => m.ResponsiveContainer as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Cell = dynamic(() => import("recharts").then((m) => m.Cell as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
import {
  Button,
  IconButton,
  Pill,
  ScreenReaderContent,
  SimpleSelect,
  TextInput,
  View,
} from "@instructure/ui";
import { Separator } from "@/components/ui/separator";
import {
  LessonWorkspaceProvider,
  useLessonWorkspace,
} from "@/components/providers/lesson-workspace-provider";
import type { SalaryEntry } from "@/lib/curriculum/types";

// ─── Constants ─────────────────────────────────────────────────────────────────

const MAX_CAREERS = 4;
const HOURS_PER_YEAR = 2080; // 40 hrs/wk × 52 wks

/** Preset COL multipliers for common Texas metro areas */
const COL_PRESETS: { label: string; value: number }[] = [
  { label: "National avg",  value: 1.0  },
  { label: "Austin, TX",    value: 0.97 },
  { label: "Houston, TX",   value: 0.93 },
  { label: "Dallas, TX",    value: 0.95 },
  { label: "San Antonio",   value: 0.90 },
  { label: "Rural TX",      value: 0.82 },
  { label: "NYC",           value: 1.37 },
  { label: "San Francisco", value: 1.51 },
];

const BAR_COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--primary) / 0.65)",
  "hsl(var(--primary) / 0.45)",
  "hsl(var(--primary) / 0.25)",
];

// ─── Helpers ───────────────────────────────────────────────────────────────────

function generateId(): string {
  return Math.random().toString(36).slice(2, 9);
}

function formatCurrency(n: number | null | undefined): string {
  if (n == null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function parseCurrencyInput(raw: string): number | null {
  const stripped = raw.replace(/[^0-9.]/g, "");
  const n = parseFloat(stripped);
  return isNaN(n) ? null : n;
}

function hourlyRate(annual: number | null): number | null {
  if (annual == null) return null;
  return Math.round((annual / HOURS_PER_YEAR) * 100) / 100;
}

function colAdjusted(annual: number | null, multiplier: number): number | null {
  if (annual == null) return null;
  return Math.round(annual * multiplier);
}

function emptyEntry(): SalaryEntry {
  return {
    id: generateId(),
    careerTitle: "",
    annualSalary: null,
    colMultiplier: 1.0,
  };
}

/** Normalize raw workspace JSON into a list of SalaryEntry */
function normalizeSalaryEntries(raw: unknown): SalaryEntry[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.salaryEntries)) return [];
  return (r.salaryEntries as SalaryEntry[]).slice(0, MAX_CAREERS);
}

/** Pull the most recently viewed careers (up to MAX_CAREERS) from careerSearchHistory */
function prefillFromHistory(history: unknown): SalaryEntry[] {
  if (!Array.isArray(history)) return [];

  type HistoryEntry = {
    title?: string;
    medianSalary?: number | null;
    onetCode?: string | null;
    searchedAt?: string;
  };

  const entries = (history as HistoryEntry[])
    .filter((e) => e && typeof e === "object" && e.title)
    .sort((a, b) => {
      // Most recent first
      const ta = a.searchedAt ? new Date(a.searchedAt).getTime() : 0;
      const tb = b.searchedAt ? new Date(b.searchedAt).getTime() : 0;
      return tb - ta;
    })
    // De-dupe by title
    .filter((e, idx, arr) => arr.findIndex((x) => x.title === e.title) === idx)
    .slice(0, MAX_CAREERS);

  return entries.map((e) => ({
    id: generateId(),
    careerTitle: e.title ?? "",
    annualSalary: e.medianSalary ?? null,
    colMultiplier: 1.0,
    onetCode: e.onetCode ?? null,
  }));
}

// ─── Props ─────────────────────────────────────────────────────────────────────

interface SalaryComparisonProps {
  classId: string;
  lessonId: string;
}

// ─── Sub-components ────────────────────────────────────────────────────────────

/** Single currency input that shows formatted value on blur */
function CurrencyInput({
  value,
  onChange,
  placeholder,
  "aria-label": ariaLabel,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  placeholder?: string;
  "aria-label"?: string;
}) {
  const [inputValue, setInputValue] = React.useState(
    value != null ? value.toString() : "",
  );
  const [isFocused, setIsFocused] = React.useState(false);

  React.useEffect(() => {
    if (!isFocused) {
      setInputValue(value != null ? value.toString() : "");
    }
  }, [value, isFocused]);

  const displayValue = isFocused
    ? inputValue
    : value != null
    ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value)
    : "";

  return (
    <TextInput
      renderLabel={<ScreenReaderContent>{ariaLabel ?? "Currency"}</ScreenReaderContent>}
      value={displayValue}
      placeholder={placeholder ?? "0"}
      renderBeforeInput={<DollarSign aria-hidden className="h-3.5 w-3.5 text-muted-foreground" />}
      onFocus={() => {
        setIsFocused(true);
        setInputValue(value != null ? value.toString() : "");
      }}
      onChange={(_, v) => {
        setInputValue(v);
        onChange(parseCurrencyInput(v));
      }}
      onBlur={() => {
        setIsFocused(false);
        const parsed = parseCurrencyInput(inputValue);
        onChange(parsed);
        setInputValue(parsed != null ? parsed.toString() : "");
      }}
    />
  );
}

/** COL multiplier select */
function ColSelect({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  const isCustom = !COL_PRESETS.some((p) => p.value === value);
  const selectValue = isCustom ? "custom" : value.toString();

  return (
    <SimpleSelect
      renderLabel={<ScreenReaderContent>Cost-of-living location</ScreenReaderContent>}
      value={selectValue}
      onChange={(_, { value: v }) => {
        const str = String(v);
        if (str !== "custom") {
          onChange(parseFloat(str));
        }
      }}
    >
      {COL_PRESETS.map((p) => {
        const optValue = p.value.toString();
        return (
          <SimpleSelect.Option key={p.label} id={optValue} value={optValue}>
            {`${p.label} (${p.value >= 1 ? "+" : ""}${Math.round((p.value - 1) * 100)}%)`}
          </SimpleSelect.Option>
        );
      })}
      {isCustom && (
        <SimpleSelect.Option id="custom" value="custom">
          {`Custom (${Math.round(value * 100)}%)`}
        </SimpleSelect.Option>
      )}
    </SimpleSelect>
  );
}

/** Horizontal bar chart for salary comparison */
function SalaryBarChart({ entries }: { entries: SalaryEntry[] }) {
  const data = entries
    .filter((e) => e.annualSalary != null)
    .map((e, i) => ({
      name: e.careerTitle.length > 16 ? e.careerTitle.slice(0, 14) + "…" : e.careerTitle || `Career ${i + 1}`,
      annual: e.annualSalary,
      adjusted: colAdjusted(e.annualSalary, e.colMultiplier),
      index: i,
    }));

  if (data.length === 0) return null;

  return (
    <div className="h-44">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 72, left: 0, bottom: 0 }}
        >
          <XAxis
            type="number"
            tickFormatter={(v: number) => `$${Math.round(v / 1000)}K`}
            tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
            axisLine={false}
            tickLine={false}
            width={90}
          />
          <Tooltip
            formatter={(v: ValueType, name: string) => [
              formatCurrency(v as number),
              name === "annual" ? "Annual" : "COL-Adjusted",
            ]}
            contentStyle={{
              fontSize: 11,
              border: "1px solid hsl(var(--border))",
              borderRadius: 6,
              background: "hsl(var(--popover))",
              color: "hsl(var(--popover-foreground))",
            }}
          />
          <Bar
            dataKey="annual"
            name="annual"
            radius={[0, 4, 4, 0]}
            label={{
              position: "right",
              formatter: (v: number) => formatCurrency(v),
              fontSize: 10,
              fill: "hsl(var(--muted-foreground))",
            }}
          >
            {data.map((d) => (
              <Cell key={d.index} fill={BAR_COLORS[d.index % BAR_COLORS.length]!} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─── Single career row ─────────────────────────────────────────────────────────

function CareerRow({
  entry,
  index,
  onUpdate,
  onRemove,
  canRemove,
}: {
  entry: SalaryEntry;
  index: number;
  onUpdate: (id: string, patch: Partial<SalaryEntry>) => void;
  onRemove: (id: string) => void;
  canRemove: boolean;
}) {
  const hourly = hourlyRate(entry.annualSalary);
  const adjusted = colAdjusted(entry.annualSalary, entry.colMultiplier);
  const colChanged = entry.colMultiplier !== 1.0;

  return (
    <View
      as="div"
      background="secondary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="small"
    >
      <div className="flex items-center gap-2">
        {/* Career number dot */}
        <span
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-primary-foreground"
          style={{ background: BAR_COLORS[index % BAR_COLORS.length] }}
        >
          {index + 1}
        </span>

        {/* Career title */}
        <div className="flex-1">
          <TextInput
            renderLabel={<ScreenReaderContent>{`Career ${index + 1} title`}</ScreenReaderContent>}
            value={entry.careerTitle}
            onChange={(_, v) => onUpdate(entry.id, { careerTitle: v })}
            placeholder={`Career ${index + 1}`}
          />
        </div>

        {canRemove && (
          <IconButton
            size="small"
            withBackground={false}
            withBorder={false}
            screenReaderLabel={`Remove ${entry.careerTitle || `career ${index + 1}`}`}
            onClick={() => onRemove(entry.id)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </IconButton>
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Annual salary */}
        <div>
          <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Annual Salary
          </label>
          <CurrencyInput
            value={entry.annualSalary}
            onChange={(v) => onUpdate(entry.id, { annualSalary: v })}
            placeholder="e.g. 65,000"
            aria-label={`Annual salary for career ${index + 1}`}
          />
        </div>

        {/* COL location */}
        <div>
          <label className="mb-1 flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            <MapPin className="h-3 w-3" />
            Location / Cost of Living
          </label>
          <ColSelect
            value={entry.colMultiplier}
            onChange={(v) => onUpdate(entry.id, { colMultiplier: v })}
          />
        </div>
      </div>

      {/* Derived stats */}
      {entry.annualSalary != null && (
        <div className="mt-3 flex flex-wrap gap-3">
          <div className="rounded-md bg-background px-2.5 py-1.5">
            <p className="text-[10px] text-muted-foreground">Hourly rate</p>
            <p className="text-sm font-semibold text-foreground">
              {formatCurrency(hourly)}/hr
            </p>
          </div>
          <div className="rounded-md bg-background px-2.5 py-1.5">
            <p className="text-[10px] text-muted-foreground">Monthly</p>
            <p className="text-sm font-semibold text-foreground">
              {formatCurrency(Math.round(entry.annualSalary / 12))}/mo
            </p>
          </div>
          {colChanged && adjusted != null && (
            <div className="rounded-md bg-primary/10 px-2.5 py-1.5">
              <p className="text-[10px] text-primary/80">COL-adjusted annual</p>
              <p className="text-sm font-semibold text-primary">
                {formatCurrency(adjusted)}
              </p>
            </div>
          )}
        </div>
      )}
    </View>
  );
}

// ─── Inner component ───────────────────────────────────────────────────────────

function SalaryComparisonInner(_props: SalaryComparisonProps) {
  const { workspace, saveFinancialPlan, isLoading } = useLessonWorkspace();
  const initialized = React.useRef(false);

  const [entries, setEntries] = React.useState<SalaryEntry[]>([emptyEntry()]);

  // On first load, prefer persisted entries, then fall back to career history pre-fill
  React.useEffect(() => {
    if (isLoading || initialized.current) return;
    initialized.current = true;

    const persisted = normalizeSalaryEntries(workspace.financialPlanData);
    if (persisted.length > 0) {
      setEntries(persisted);
      return;
    }

    const fromHistory = prefillFromHistory(workspace.careerSearchHistory);
    if (fromHistory.length > 0) {
      setEntries(fromHistory);
    }
  }, [isLoading, workspace.financialPlanData, workspace.careerSearchHistory]);

  // Persist on every entries change — merges into financialPlanData
  React.useEffect(() => {
    if (!initialized.current) return;
    const existing = workspace.financialPlanData as Record<string, unknown> | null;
    saveFinancialPlan({
      ...(existing ?? {}),
      salaryEntries: entries,
      lastUpdated: new Date().toISOString(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  // ── Handlers ──
  function handleUpdate(id: string, patch: Partial<SalaryEntry>) {
    setEntries((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    );
  }

  function handleRemove(id: string) {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  }

  function handleAdd() {
    if (entries.length >= MAX_CAREERS) return;
    setEntries((prev) => [...prev, emptyEntry()]);
  }

  // ── Loading ──
  if (isLoading) {
    return (
      <View as="div" padding="medium">
        <div className="space-y-4">
          <View as="div" background="secondary" borderRadius="medium" height="2rem" width="12rem" />
          <View as="div" background="secondary" borderRadius="medium" height="6rem" width="100%" />
          <View as="div" background="secondary" borderRadius="medium" height="6rem" width="100%" />
        </div>
      </View>
    );
  }

  const filledEntries = entries.filter((e) => e.annualSalary != null);

  return (
    <View
      as="div"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      shadow="resting"
    >
      {/* Header */}
      <div className="border-b border-border px-6 py-4">
        <h2 className="text-base font-semibold text-foreground">Salary Comparison</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Compare up to {MAX_CAREERS} careers side-by-side. Adjust for your location&apos;s cost of living.
        </p>
      </div>

      <div className="space-y-4 p-6">
        {/* Career rows */}
        {entries.map((entry, i) => (
          <CareerRow
            key={entry.id}
            entry={entry}
            index={i}
            onUpdate={handleUpdate}
            onRemove={handleRemove}
            canRemove={entries.length > 1}
          />
        ))}

        {entries.length < MAX_CAREERS && (
          <Button
            size="small"
            color="secondary"
            withBackground={false}
            onClick={handleAdd}
            renderIcon={<PlusCircle className="h-3.5 w-3.5" />}
          >
            {`Add career (${entries.length}/${MAX_CAREERS})`}
          </Button>
        )}

        {/* Bar chart */}
        {filledEntries.length >= 1 && (
          <>
            <Separator />
            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Annual Salary Comparison
              </p>
              <ChartSection skeletonClassName="h-44 w-full rounded-lg">
                <SalaryBarChart entries={entries} />
              </ChartSection>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {entries.map((e, i) =>
                  e.annualSalary != null ? (
                    <span key={e.id} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span
                        className="inline-block h-2 w-3 rounded-sm"
                        style={{ background: BAR_COLORS[i % BAR_COLORS.length] }}
                      />
                      {e.careerTitle || `Career ${i + 1}`}
                    </span>
                  ) : null,
                )}
              </div>
            </div>
          </>
        )}

        {/* Summary table */}
        {filledEntries.length >= 2 && (
          <>
            <Separator />
            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Side-by-Side Summary
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="pb-2 pr-3 text-left font-medium text-muted-foreground">Career</th>
                      <th className="pb-2 pr-3 text-right font-medium text-muted-foreground">Annual</th>
                      <th className="pb-2 pr-3 text-right font-medium text-muted-foreground">Hourly</th>
                      <th className="pb-2 text-right font-medium text-muted-foreground">COL-Adjusted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {entries
                      .filter((e) => e.annualSalary != null)
                      .map((e, i) => {
                        const isHighest =
                          e.annualSalary ===
                          Math.max(...filledEntries.map((x) => x.annualSalary ?? 0));
                        return (
                          <tr key={e.id} className="py-2">
                            <td className="py-2 pr-3 font-medium text-foreground">
                              <span className="flex items-center gap-1.5">
                                <span
                                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                                  style={{ background: BAR_COLORS[entries.indexOf(e) % BAR_COLORS.length] }}
                                />
                                {e.careerTitle || `Career ${i + 1}`}
                                {isHighest && filledEntries.length > 1 && (
                                  <Pill color="success">★ Highest</Pill>
                                )}
                              </span>
                            </td>
                            <td className="py-2 pr-3 text-right tabular-nums text-foreground">
                              {formatCurrency(e.annualSalary)}
                            </td>
                            <td className="py-2 pr-3 text-right tabular-nums text-foreground">
                              {formatCurrency(hourlyRate(e.annualSalary))}/hr
                            </td>
                            <td className="py-2 text-right tabular-nums text-foreground">
                              {e.colMultiplier !== 1.0
                                ? formatCurrency(colAdjusted(e.annualSalary, e.colMultiplier))
                                : <span className="text-muted-foreground">—</span>}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[10px] text-muted-foreground">
                Hourly based on {HOURS_PER_YEAR.toLocaleString()} hrs/year (40 hrs/wk). COL-adjusted uses location multiplier.
              </p>
            </div>
          </>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-border px-6 py-3">
        <p className="text-xs text-muted-foreground">
          Data entered manually. Salary data pre-filled from Career Explorer when available.
        </p>
      </div>
    </View>
  );
}

// ─── Public export ─────────────────────────────────────────────────────────────

export function SalaryComparison({ classId, lessonId }: SalaryComparisonProps) {
  return (
    <LessonWorkspaceProvider
      key={`${classId}:${lessonId}`}
      classId={classId}
      lessonId={lessonId}
    >
      <SalaryComparisonInner classId={classId} lessonId={lessonId} />
    </LessonWorkspaceProvider>
  );
}
