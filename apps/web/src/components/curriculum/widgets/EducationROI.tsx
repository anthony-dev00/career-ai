"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { ChartSection } from "./ChartSection";

const LineChart = dynamic(() => import("recharts").then((m) => m.LineChart as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Line = dynamic(() => import("recharts").then((m) => m.Line as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const XAxis = dynamic(() => import("recharts").then((m) => m.XAxis as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const YAxis = dynamic(() => import("recharts").then((m) => m.YAxis as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const CartesianGrid = dynamic(() => import("recharts").then((m) => m.CartesianGrid as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Tooltip = dynamic(() => import("recharts").then((m) => m.Tooltip as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Legend = dynamic(() => import("recharts").then((m) => m.Legend as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const ResponsiveContainer = dynamic(() => import("recharts").then((m) => m.ResponsiveContainer as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const ReferenceLine = dynamic(() => import("recharts").then((m) => m.ReferenceLine as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
import { Search, X, Loader2, TrendingUp, Clock, DollarSign, Percent, ArrowLeftRight, Check } from "lucide-react";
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
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import type { CareerSerialized } from "@/lib/career/types";

// ─── Types ─────────────────────────────────────────────────────────────────────

interface EducationPath {
  id: string;
  label: string;
  typicalYears: number;
  typicalCost: number;
}

interface ROIInputs {
  careerId: string | null;
  careerTitle: string;
  pathId: string;
  years: number;
  tuitionCost: number;
  currentSalary: number;
  postSalary: number;
  annualRaisePercent: number;
}

interface ChartDataPoint {
  year: number;
  without: number;
  with: number;
}

// ─── Constants ─────────────────────────────────────────────────────────────────

const EDUCATION_PATHS: EducationPath[] = [
  { id: "none",        label: "No additional education",  typicalYears: 0, typicalCost: 0 },
  { id: "certificate", label: "Certificate / Bootcamp",   typicalYears: 1, typicalCost: 8_000 },
  { id: "associates",  label: "Associate's Degree",       typicalYears: 2, typicalCost: 18_000 },
  { id: "bachelors",   label: "Bachelor's Degree",        typicalYears: 4, typicalCost: 60_000 },
  { id: "masters",     label: "Master's Degree",          typicalYears: 2, typicalCost: 40_000 },
  { id: "doctoral",    label: "Doctoral / Professional",  typicalYears: 4, typicalCost: 90_000 },
];

const DEFAULT_INPUTS: ROIInputs = {
  careerId: null,
  careerTitle: "",
  pathId: "bachelors",
  years: 4,
  tuitionCost: 60_000,
  currentSalary: 35_000,
  postSalary: 65_000,
  annualRaisePercent: 3,
};

const CHART_HORIZONS = [10, 20, 30] as const;
type ChartHorizon = (typeof CHART_HORIZONS)[number];

// ─── Helpers ───────────────────────────────────────────────────────────────────

function formatCurrency(value: number, compact = false): string {
  if (compact) {
    if (Math.abs(value) >= 1_000_000)
      return `$${(value / 1_000_000).toFixed(1)}M`;
    if (Math.abs(value) >= 1_000)
      return `$${(value / 1_000).toFixed(0)}K`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function parseCurrencyInput(raw: string): number {
  const stripped = raw.replace(/[^0-9.]/g, "");
  const n = parseFloat(stripped);
  return isNaN(n) ? 0 : Math.max(0, n);
}

/**
 * Compute cumulative earnings year-by-year.
 *
 * Without education: compound growth on currentSalary from year 0.
 * With education:    $0 earned for `educationYears`, then postSalary
 *                    compounded, minus upfront tuitionCost from cumulative.
 *
 * When pathId is "none" tuition is treated as $0 so the chart baseline is
 * clean even if the user had previously typed a tuition value.
 */
function computeEarnings(
  inputs: ROIInputs,
  horizonYears: number,
): ChartDataPoint[] {
  const raise = inputs.annualRaisePercent / 100;
  const points: ChartDataPoint[] = [];
  // Treat "no education" path as zero tuition regardless of any typed value
  const tuition = inputs.pathId === "none" ? 0 : inputs.tuitionCost;
  const schoolYears = inputs.pathId === "none" ? 0 : inputs.years;

  let cumulativeWithout = 0;
  let cumulativeWith = -tuition; // pay tuition upfront

  for (let year = 1; year <= horizonYears; year++) {
    // Without education: salary grows each year
    const salaryWithout = inputs.currentSalary * Math.pow(1 + raise, year - 1);
    cumulativeWithout += salaryWithout;

    // With education: no income during school, then post-salary
    const yearsWorking = year - schoolYears;
    if (yearsWorking > 0) {
      const salaryWith = inputs.postSalary * Math.pow(1 + raise, yearsWorking - 1);
      cumulativeWith += salaryWith;
    }

    points.push({
      year,
      without: Math.round(cumulativeWithout),
      with: Math.round(cumulativeWith),
    });
  }
  return points;
}

interface ROIMetrics {
  totalCost: number;
  breakEvenYear: number | null;
  lifetimeDiff: number;
  roiPercent: number | null;
  /** Expose computed points so callers can reuse them for the chart. */
  data: ChartDataPoint[];
}

function computeMetrics(inputs: ROIInputs, horizon: ChartHorizon): ROIMetrics {
  // computeEarnings already normalises "none" path — call once and reuse.
  const data = computeEarnings(inputs, horizon);
  const last = data[data.length - 1]!;
  const lifetimeDiff = last.with - last.without;

  // No investment made — break-even and ROI are meaningless.
  if (inputs.pathId === "none" || (inputs.tuitionCost === 0 && inputs.years === 0)) {
    return { totalCost: 0, breakEvenYear: null, lifetimeDiff, roiPercent: null, data };
  }

  // Break-even: first year where cumulative with >= cumulative without
  let breakEvenYear: number | null = null;
  for (const point of data) {
    if (point.with >= point.without) {
      breakEvenYear = point.year;
      break;
    }
  }

  // Total cost = tuition + foregone income during school years (opportunity cost)
  const totalCost = inputs.tuitionCost + inputs.currentSalary * inputs.years;

  const roiPercent =
    inputs.tuitionCost > 0
      ? (lifetimeDiff / inputs.tuitionCost) * 100
      : null;

  return { totalCost, breakEvenYear, lifetimeDiff, roiPercent, data };
}

// ─── Career Search Dropdown ─────────────────────────────────────────────────────

interface CareerPickerProps {
  value: { id: string | null; title: string };
  onChange: (career: CareerSerialized | null) => void;
  label?: string;
}

async function searchCareers(q: string): Promise<CareerSerialized[]> {
  if (!q.trim()) return [];
  const params = new URLSearchParams({ q: q.trim(), limit: "8", offset: "0" });
  const res = await fetch(`/api/career/search?${params.toString()}`);
  if (!res.ok) return [];
  const body = (await res.json()) as {
    data?: { items: CareerSerialized[] };
  };
  return body.data?.items ?? [];
}

function CareerPicker({ value, onChange, label }: CareerPickerProps) {
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<CareerSerialized[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Clear pending debounce on unmount to avoid state updates on unmounted component
  React.useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  // Reset active index whenever results change
  React.useEffect(() => { setActiveIndex(-1); }, [results]);

  function handleInput(_e: React.SyntheticEvent, q: string) {
    setQuery(q);
    setOpen(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!q.trim()) { setResults([]); setIsLoading(false); return; }
    setIsLoading(true);
    debounceRef.current = setTimeout(async () => {
      const res = await searchCareers(q);
      setResults(res);
      setIsLoading(false);
    }, 300);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      const career = results[activeIndex];
      if (career) handleSelect(career);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  // Scroll active item into view
  React.useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    const item = listRef.current.children[activeIndex] as HTMLElement | undefined;
    item?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function handleSelect(career: CareerSerialized) {
    onChange(career);
    setQuery("");
    setOpen(false);
    setActiveIndex(-1);
    setResults([]);
  }

  function handleClear() {
    onChange(null);
    setQuery("");
    setResults([]);
    setActiveIndex(-1);
  }

  const displayValue = value.id ? value.title : query;

  return (
    <div ref={containerRef} className="relative w-full">
      <TextInput
        renderLabel={label ?? <ScreenReaderContent>Career</ScreenReaderContent>}
        value={displayValue}
        onChange={handleInput}
        onKeyDown={handleKeyDown}
        onFocus={() => { if (query || results.length) setOpen(true); }}
        placeholder="Search by career title…"
        renderBeforeInput={<Search aria-hidden className="h-3.5 w-3.5 text-muted-foreground" />}
        renderAfterInput={
          (value.id || query) ? (
            <IconButton
              size="small"
              withBackground={false}
              withBorder={false}
              screenReaderLabel="Clear career"
              onClick={handleClear}
            >
              <X className="h-3.5 w-3.5" />
            </IconButton>
          ) : null
        }
      />

      {open && (isLoading || results.length > 0) && (
        <div className="absolute z-50 mt-1 w-full rounded-md border border-border bg-popover shadow-lg">
          {isLoading ? (
            <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" />
              Searching…
            </div>
          ) : (
            <div ref={listRef} className="max-h-52 overflow-auto" role="listbox">
              {results.map((career, idx) => (
                <button
                  key={career.id}
                  role="option"
                  aria-selected={idx === activeIndex}
                  onClick={() => handleSelect(career)}
                  className={cn(
                    "flex w-full items-start gap-2 px-3 py-2 text-left text-sm focus:outline-none",
                    idx === activeIndex ? "bg-muted/80" : "hover:bg-muted/60",
                  )}
                >
                  <div className="flex-1 min-w-0">
                    <p className="truncate font-medium text-foreground">{career.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {career.cluster} ·{" "}
                      {career.medianSalary != null
                        ? formatCurrency(career.medianSalary)
                        : "—"}
                      /yr
                    </p>
                  </div>
                  {career.id === value.id && (
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Currency Input ─────────────────────────────────────────────────────────────

function CurrencyInput({
  value,
  onChange,
  label,
  placeholder,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  label?: string;
  placeholder?: string;
  className?: string;
}) {
  const [focused, setFocused] = React.useState(false);
  const [raw, setRaw] = React.useState(value > 0 ? String(value) : "");

  React.useEffect(() => {
    if (!focused) setRaw(value > 0 ? String(value) : "");
  }, [value, focused]);

  return (
    <div className={cn("w-full", className)}>
      <TextInput
        renderLabel={label ?? <ScreenReaderContent>Currency</ScreenReaderContent>}
        value={focused ? raw : value > 0 ? formatCurrency(value).replace("$", "") : ""}
        placeholder={placeholder ?? "0"}
        renderBeforeInput={<DollarSign aria-hidden className="h-3.5 w-3.5 text-muted-foreground" />}
        onFocus={() => { setFocused(true); setRaw(value > 0 ? String(value) : ""); }}
        onChange={(_, v) => { setRaw(v); onChange(parseCurrencyInput(v)); }}
        onBlur={() => { setFocused(false); }}
      />
    </div>
  );
}

// ─── Number Input ───────────────────────────────────────────────────────────────

function NumberInput({
  value,
  onChange,
  label,
  suffix,
  min = 0,
  max,
}: {
  value: number;
  onChange: (v: number) => void;
  label?: string;
  suffix?: string;
  min?: number;
  max?: number;
}) {
  // Keep a local string so the field can be empty while the user is typing
  const [raw, setRaw] = React.useState(String(value));
  const [focused, setFocused] = React.useState(false);

  // Sync external value changes when not focused (e.g. path auto-fill)
  React.useEffect(() => {
    if (!focused) setRaw(String(value));
  }, [value, focused]);

  function handleChange(_e: React.SyntheticEvent, str: string) {
    setRaw(str);
    const n = parseFloat(str);
    // Only propagate valid numbers; empty/NaN resolves on blur
    if (!isNaN(n)) {
      onChange(Math.max(min, max !== undefined ? Math.min(max, n) : n));
    }
  }

  function handleBlur() {
    setFocused(false);
    const n = parseFloat(raw);
    // On blur, commit a clean value — fall back to min if blank/NaN
    const clamped = isNaN(n) ? min : Math.max(min, max !== undefined ? Math.min(max, n) : n);
    onChange(clamped);
    setRaw(String(clamped));
  }

  return (
    <div className="w-full">
      <TextInput
        renderLabel={label ?? <ScreenReaderContent>Number</ScreenReaderContent>}
        value={focused ? raw : String(value)}
        onChange={handleChange}
        onFocus={() => { setFocused(true); setRaw(String(value)); }}
        onBlur={handleBlur}
        renderAfterInput={
          suffix ? (
            <span className="text-xs text-muted-foreground">{suffix}</span>
          ) : null
        }
      />
    </div>
  );
}

// ─── Metric Card ────────────────────────────────────────────────────────────────

function MetricCard({
  icon: Icon,
  label,
  value,
  sub,
  positive,
  muted,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  sub?: string;
  positive?: boolean;
  muted?: boolean;
}) {
  return (
    <View
      as="div"
      background="secondary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="small"
    >
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <p className="text-[10px] font-medium uppercase tracking-wide">{label}</p>
      </div>
      <p
        className={cn(
          "mt-1.5 text-base font-bold",
          positive === true && "text-emerald-600 dark:text-emerald-400",
          positive === false && "text-red-600 dark:text-red-400",
          muted && "text-muted-foreground",
        )}
      >
        {value}
      </p>
      {sub && <p className="mt-0.5 text-[10px] text-muted-foreground">{sub}</p>}
    </View>
  );
}

// ─── ROI Form Panel ─────────────────────────────────────────────────────────────

interface ROIFormProps {
  inputs: ROIInputs;
  onChange: (next: ROIInputs) => void;
  label?: string;
}

function ROIForm({ inputs, onChange, label }: ROIFormProps) {
  const selectedPath = EDUCATION_PATHS.find((p) => p.id === inputs.pathId);

  function handleCareerSelect(career: CareerSerialized | null) {
    if (!career) {
      onChange({ ...inputs, careerId: null, careerTitle: "" });
      return;
    }
    // Only auto-fill postSalary (the target career's expected salary).
    // currentSalary represents what the student earns *before* the education
    // path, so it should stay at whatever the user has set.
    const salaryRange = career.salaryRange as Record<string, number> | null;
    const postSalary =
      salaryRange?.high ?? (career.medianSalary ? Math.round(career.medianSalary * 1.35) : inputs.postSalary);
    onChange({
      ...inputs,
      careerId: career.id,
      careerTitle: career.title,
      postSalary,
    });
  }

  function handlePathChange(pathId: string) {
    const path = EDUCATION_PATHS.find((p) => p.id === pathId);
    if (!path) return;
    onChange({ ...inputs, pathId, years: path.typicalYears, tuitionCost: path.typicalCost });
  }

  return (
    <div className="space-y-4">
      {label && (
        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
      )}

      {/* Career picker */}
      <CareerPicker
        value={{ id: inputs.careerId, title: inputs.careerTitle }}
        onChange={handleCareerSelect}
        label="Career (optional auto-fill)"
      />

      {/* Education path */}
      <div>
        <SimpleSelect
          renderLabel="Education path"
          value={inputs.pathId}
          onChange={(_, { value }) => handlePathChange(String(value))}
        >
          {EDUCATION_PATHS.map((p) => (
            <SimpleSelect.Option key={p.id} id={p.id} value={p.id}>
              {p.label}
            </SimpleSelect.Option>
          ))}
        </SimpleSelect>
        {selectedPath && selectedPath.id !== "none" && (
          <p className="mt-1 text-[11px] text-muted-foreground">
            Typical: {selectedPath.typicalYears} yr · {formatCurrency(selectedPath.typicalCost)} tuition
          </p>
        )}
      </div>

      {/* Years + Tuition — only if education path selected */}
      {inputs.pathId !== "none" && (
        <div className="grid grid-cols-2 gap-3">
          <NumberInput
            label="Years in school"
            value={inputs.years}
            onChange={(v) => onChange({ ...inputs, years: v })}
            min={0}
            max={12}
            suffix="yr"
          />
          <CurrencyInput
            label="Total tuition"
            value={inputs.tuitionCost}
            onChange={(v) => onChange({ ...inputs, tuitionCost: v })}
            placeholder="60,000"
          />
        </div>
      )}

      {/* Salaries */}
      <div className="grid grid-cols-2 gap-3">
        <CurrencyInput
          label="Current salary/yr"
          value={inputs.currentSalary}
          onChange={(v) => onChange({ ...inputs, currentSalary: v })}
          placeholder="35,000"
        />
        <CurrencyInput
          label="Post-education salary/yr"
          value={inputs.postSalary}
          onChange={(v) => onChange({ ...inputs, postSalary: v })}
          placeholder="65,000"
        />
      </div>

      {/* Annual raise slider */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Annual raise
          </label>
          <span className="text-xs font-semibold text-foreground">
            {inputs.annualRaisePercent}%
          </span>
        </div>
        {/* TODO: InstUI — no slider primitive available, kept shadcn Slider */}
        <Slider
          min={0}
          max={10}
          step={0.5}
          value={[inputs.annualRaisePercent]}
          onValueChange={([v]) => onChange({ ...inputs, annualRaisePercent: v! })}
          className="w-full"
        />
        <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
          <span>0%</span>
          <span>5%</span>
          <span>10%</span>
        </div>
      </div>
    </div>
  );
}

// ─── Chart ─────────────────────────────────────────────────────────────────────

const CHART_COLORS = {
  without: "hsl(var(--chart-3, 32 95% 44%))",
  with: "hsl(var(--chart-1, 221 83% 53%))",
  withB: "hsl(var(--chart-5, 162 72% 40%))",
  withoutB: "hsl(var(--chart-4, 271 81% 56%))",
};

function EarningsChart({
  dataA,
  dataB,
  breakEvenYearA,
  breakEvenYearB,
  labelA,
  labelB,
  compareMode,
}: {
  dataA: ChartDataPoint[];
  dataB?: ChartDataPoint[];
  breakEvenYearA: number | null;
  breakEvenYearB?: number | null;
  labelA: string;
  labelB?: string;
  compareMode: boolean;
}) {
  // Always use stable, collision-proof dataKeys — career titles go in the Legend only.
  // Using dynamic label strings as object keys caused silent data overwrite when
  // both paths pointed to the same career.
  const KEY_A_NO  = "a-no-edu";
  const KEY_A_EDU = "a-with-edu";
  const KEY_B_NO  = "b-no-edu";
  const KEY_B_EDU = "b-with-edu";

  const merged = dataA.map((pt, i) => ({
    year: pt.year,
    [KEY_A_NO]:  pt.without,
    [KEY_A_EDU]: pt.with,
    ...(dataB && dataB[i]
      ? { [KEY_B_NO]: dataB[i]!.without, [KEY_B_EDU]: dataB[i]!.with }
      : {}),
  }));

  // Human-readable names for Legend / Tooltip — these can be anything, they're display-only
  const nameANo  = `${labelA} (no edu)`;
  const nameAEdu = `${labelA} (w/ edu)`;
  const nameBNo  = labelB ? `${labelB} (no edu)` : "";
  const nameBEdu = labelB ? `${labelB} (w/ edu)` : "";

  const lines: { key: string; name: string; color: string; dashed?: boolean }[] = [
    { key: KEY_A_NO,  name: nameANo,  color: CHART_COLORS.without, dashed: true },
    { key: KEY_A_EDU, name: nameAEdu, color: CHART_COLORS.with },
  ];
  if (compareMode && dataB) {
    lines.push({ key: KEY_B_NO,  name: nameBNo,  color: CHART_COLORS.withoutB, dashed: true });
    lines.push({ key: KEY_B_EDU, name: nameBEdu, color: CHART_COLORS.withB });
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={merged} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
        <XAxis
          dataKey="year"
          tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
          tickLine={false}
          axisLine={false}
          label={{ value: "Years", position: "insideBottomRight", offset: -4, fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
        />
        <YAxis
          tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v: number) => formatCurrency(v, true)}
          width={56}
        />
        <Tooltip
          formatter={(v: unknown, key: string) => {
            const line = lines.find((l) => l.key === key);
            return [formatCurrency(v as number), line?.name ?? key];
          }}
          labelFormatter={(l: number) => `Year ${l}`}
          contentStyle={{
            fontSize: 11,
            border: "1px solid hsl(var(--border))",
            borderRadius: 6,
            background: "hsl(var(--popover))",
            color: "hsl(var(--popover-foreground))",
          }}
        />
        <Legend
          wrapperStyle={{ fontSize: 10, paddingTop: 8 }}
          formatter={(key: string) => {
            const line = lines.find((l) => l.key === key);
            return (
              <span style={{ color: "hsl(var(--foreground))" }}>
                {line?.name ?? key}
              </span>
            );
          }}
        />
        {breakEvenYearA && (
          <ReferenceLine
            x={breakEvenYearA}
            stroke={CHART_COLORS.with}
            strokeDasharray="4 4"
            label={{ value: `Break-even yr ${breakEvenYearA}`, fontSize: 9, fill: CHART_COLORS.with, position: "top" }}
          />
        )}
        {compareMode && breakEvenYearB && (
          <ReferenceLine
            x={breakEvenYearB}
            stroke={CHART_COLORS.withB}
            strokeDasharray="4 4"
            label={{ value: `Break-even yr ${breakEvenYearB}`, fontSize: 9, fill: CHART_COLORS.withB, position: "insideTopRight" }}
          />
        )}
        {lines.map((l) => (
          <Line
            key={l.key}
            type="monotone"
            dataKey={l.key}
            name={l.name}
            stroke={l.color}
            strokeWidth={2}
            strokeDasharray={l.dashed ? "5 4" : undefined}
            dot={false}
            activeDot={{ r: 4 }}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

// ─── Metrics Panel ──────────────────────────────────────────────────────────────

function MetricsPanel({
  inputs,
  horizon,
  label,
  colorClass,
}: {
  inputs: ROIInputs;
  horizon: ChartHorizon;
  label?: string;
  colorClass?: string;
}) {
  const { totalCost, breakEvenYear, lifetimeDiff, roiPercent } = computeMetrics(inputs, horizon);
  const isPositive = lifetimeDiff >= 0;

  return (
    <div className="space-y-2">
      {label && (
        <p className={cn("text-xs font-bold uppercase tracking-widest", colorClass ?? "text-muted-foreground")}>
          {label}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <MetricCard
          icon={DollarSign}
          label="Total edu cost"
          value={formatCurrency(totalCost, true)}
          sub={inputs.tuitionCost > 0 ? "tuition + opportunity cost" : "no investment"}
        />
        <MetricCard
          icon={Clock}
          label="Break-even"
          value={breakEvenYear ? `Year ${breakEvenYear}` : "Never"}
          sub={`within ${horizon} years`}
          positive={breakEvenYear !== null}
          muted={breakEvenYear === null}
        />
        <MetricCard
          icon={TrendingUp}
          label={`${horizon}-yr difference`}
          value={formatCurrency(Math.abs(lifetimeDiff), true)}
          sub={isPositive ? "earned more w/ edu" : "earned less w/ edu"}
          positive={isPositive}
        />
        <MetricCard
          icon={Percent}
          label="ROI"
          value={roiPercent !== null ? `${Math.round(roiPercent)}%` : "—"}
          sub="on tuition invested"
          positive={roiPercent !== null ? roiPercent > 0 : undefined}
          muted={roiPercent === null}
        />
      </div>
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────────

interface EducationROIProps {
  classId: string;
  lessonId: string;
}

export function EducationROI(_props: EducationROIProps) {
  const [compareMode, setCompareMode] = React.useState(false);
  const [horizon, setHorizon] = React.useState<ChartHorizon>(30);

  const [inputsA, setInputsA] = React.useState<ROIInputs>({ ...DEFAULT_INPUTS });
  const [inputsB, setInputsB] = React.useState<ROIInputs>({
    ...DEFAULT_INPUTS,
    pathId: "associates",
    years: 2,
    tuitionCost: 18_000,
    postSalary: 52_000,
  });

  // computeMetrics now returns data points too — reuse them to avoid double computation.
  const metricsA = React.useMemo(() => computeMetrics(inputsA, horizon), [inputsA, horizon]);
  const metricsB = React.useMemo(() => computeMetrics(inputsB, horizon), [inputsB, horizon]);

  // Stable display labels for the chart — always "Path A / Path B" in compare mode
  // to avoid any collision when both paths select the same career title.
  const chartLabelA = compareMode ? "Path A" : (inputsA.careerTitle || "Career");
  const chartLabelB = "Path B";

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
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-6 py-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">Education ROI Calculator</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Compare education paths and see when (or whether) they pay off.
          </p>
        </div>
        <Button
          size="small"
          color={compareMode ? "primary" : "secondary"}
          onClick={() => setCompareMode((v) => !v)}
          renderIcon={<ArrowLeftRight className="h-3.5 w-3.5" />}
        >
          {compareMode ? "Single mode" : "Compare paths"}
        </Button>
      </div>

      <div className="space-y-6 p-6">
        {/* Input forms */}
        {compareMode ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Use concrete Tailwind classes instead of border-chart-*//* which requires extra config */}
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-950/40">
              <ROIForm
                inputs={inputsA}
                onChange={setInputsA}
                label="Path A"
              />
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/40">
              <ROIForm
                inputs={inputsB}
                onChange={setInputsB}
                label="Path B"
              />
            </div>
          </div>
        ) : (
          <ROIForm inputs={inputsA} onChange={setInputsA} />
        )}

        <Separator />

        {/* Metrics */}
        {compareMode ? (
          <div className="space-y-4">
            <MetricsPanel
              inputs={inputsA}
              horizon={horizon}
              label="Path A"
              colorClass="text-blue-600 dark:text-blue-400"
            />
            <MetricsPanel
              inputs={inputsB}
              horizon={horizon}
              label="Path B"
              colorClass="text-emerald-600 dark:text-emerald-400"
            />
          </div>
        ) : (
          <MetricsPanel inputs={inputsA} horizon={horizon} />
        )}

        <Separator />

        {/* Chart */}
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Cumulative earnings over time
            </p>
            {/* Horizon toggle */}
            <div className="flex gap-1">
              {CHART_HORIZONS.map((h) => (
                <Button
                  key={h}
                  size="small"
                  color={horizon === h ? "primary" : "secondary"}
                  onClick={() => setHorizon(h)}
                >
                  {`${h} yr`}
                </Button>
              ))}
            </div>
          </div>

          <ChartSection skeletonClassName="h-[260px] w-full rounded-lg">
            <EarningsChart
              dataA={metricsA.data}
              dataB={compareMode ? metricsB.data : undefined}
              breakEvenYearA={metricsA.breakEvenYear}
              breakEvenYearB={compareMode ? metricsB.breakEvenYear : undefined}
              labelA={chartLabelA}
              labelB={compareMode ? chartLabelB : undefined}
              compareMode={compareMode}
            />
          </ChartSection>

          <p className="mt-2 text-[10px] text-muted-foreground">
            Dashed lines = without education · Solid lines = with education.
            Break-even shown when cumulative earnings cross over.
            Model assumes upfront tuition cost and no income during school years.
          </p>
        </div>

        {/* Compare verdict — only in compare mode */}
        {compareMode && (
          <>
            <Separator />
            <View
              as="div"
              background="secondary"
              borderWidth="small"
              borderColor="primary"
              borderRadius="medium"
              padding="small"
            >
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                At a glance
              </p>
              {(() => {
                const aBreaks = metricsA.breakEvenYear;
                const bBreaks = metricsB.breakEvenYear;
                const aDiff = metricsA.lifetimeDiff;
                const bDiff = metricsB.lifetimeDiff;

                if (!aBreaks && !bBreaks) {
                  return (
                    <p className="text-sm text-foreground">
                      Neither path breaks even within {horizon} years at these inputs. Consider adjusting salary expectations or a shorter program.
                    </p>
                  );
                }
                if (aBreaks && !bBreaks) {
                  return (
                    <p className="text-sm text-foreground">
                      <Pill color="info">Path A</Pill> breaks even at year {aBreaks} — Path B does not within {horizon} years.
                    </p>
                  );
                }
                if (!aBreaks && bBreaks) {
                  return (
                    <p className="text-sm text-foreground">
                      <Pill color="info">Path B</Pill> breaks even at year {bBreaks} — Path A does not within {horizon} years.
                    </p>
                  );
                }
                // Both break even
                const winner = aDiff >= bDiff ? "A" : "B";
                const loserDiff = Math.min(aDiff, bDiff);
                const winnerDiff = Math.max(aDiff, bDiff);
                const earlierBreak = (aBreaks ?? 999) <= (bBreaks ?? 999) ? "A" : "B";
                return (
                  <p className="text-sm text-foreground">
                    Both paths break even.{" "}
                    <Pill color="success">{`Path ${winner}`}</Pill> yields {formatCurrency(Math.abs(winnerDiff - loserDiff), true)} more over {horizon} years.
                    {earlierBreak !== winner && (
                      <> Path {earlierBreak} breaks even sooner (year {earlierBreak === "A" ? aBreaks : bBreaks}).</>
                    )}
                  </p>
                );
              })()}
            </View>
          </>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-border px-6 py-3">
        <p className="text-xs text-muted-foreground">
          Estimates only · Assumes compound salary growth of {inputsA.annualRaisePercent}%/yr{compareMode ? ` (A) / ${inputsB.annualRaisePercent}%/yr (B)` : ""} · Does not account for taxes, living expenses, or loan interest
        </p>
      </div>
    </View>
  );
}
