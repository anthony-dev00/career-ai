"use client";

import * as React from "react";
import { PlusCircle, Trash2, DollarSign, TrendingDown, TrendingUp, Minus, Download, Loader2 } from "lucide-react";
import dynamic from "next/dynamic";
import { ChartSection } from "./ChartSection";

const PieChart = dynamic(() => import("recharts").then((m) => m.PieChart as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Pie = dynamic(() => import("recharts").then((m) => m.Pie as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Cell = dynamic(() => import("recharts").then((m) => m.Cell as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const Tooltip = dynamic(() => import("recharts").then((m) => m.Tooltip as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
const ResponsiveContainer = dynamic(() => import("recharts").then((m) => m.ResponsiveContainer as unknown as React.ComponentType<Record<string, unknown>>), { ssr: false });
import { toast } from "sonner";
import { Button, IconButton, TextInput, View, ScreenReaderContent } from "@instructure/ui";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import {
  LessonWorkspaceProvider,
  useLessonWorkspace,
} from "@/components/providers/lesson-workspace-provider";
import { LessonWorkspaceLocalProvider } from "@/components/providers/lesson-workspace-local-provider";
import { useOptionalLessonWorkspace } from "@/components/providers/useOptionalLessonWorkspace";
import type { BudgetCategory, FinancialPlan } from "@/lib/curriculum/types";

// ─── Constants ─────────────────────────────────────────────────────────────────

const PRESET_CATEGORIES: BudgetCategory[] = [
  { id: "housing",   label: "Housing",     monthlyAmount: 0, color: "hsl(var(--chart-1, 221 83% 53%))" },
  { id: "food",      label: "Food",        monthlyAmount: 0, color: "hsl(var(--chart-2, 142 76% 36%))" },
  { id: "transport", label: "Transport",   monthlyAmount: 0, color: "hsl(var(--chart-3, 32 95% 44%))" },
  { id: "education", label: "Education",   monthlyAmount: 0, color: "hsl(var(--chart-4, 271 81% 56%))" },
  { id: "savings",   label: "Savings",     monthlyAmount: 0, color: "hsl(var(--chart-5, 162 72% 40%))" },
  { id: "personal",  label: "Personal",    monthlyAmount: 0, color: "hsl(var(--primary) / 0.55)"       },
];

const FALLBACK_COLORS = [
  "hsl(221 83% 53%)",
  "hsl(142 76% 36%)",
  "hsl(32 95% 44%)",
  "hsl(271 81% 56%)",
  "hsl(162 72% 40%)",
  "hsl(0 72% 51%)",
  "hsl(200 80% 46%)",
];

function categoryColor(cat: BudgetCategory, index: number): string {
  return cat.color ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length]!;
}

function emptyPlan(): FinancialPlan {
  return {
    monthlyIncome: 0,
    categories: PRESET_CATEGORIES.map((c) => ({ ...c })),
    salaryEntries: [],
    lastUpdated: new Date().toISOString(),
  };
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

/** Parse a raw workspace JSON value into FinancialPlan, falling back to empty. */
function normalizePlan(raw: unknown): FinancialPlan {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return emptyPlan();
  const r = raw as Record<string, unknown>;
  return {
    monthlyIncome: typeof r.monthlyIncome === "number" ? r.monthlyIncome : 0,
    categories: Array.isArray(r.categories)
      ? (r.categories as BudgetCategory[])
      : PRESET_CATEGORIES.map((c) => ({ ...c })),
    salaryEntries: Array.isArray(r.salaryEntries) ? r.salaryEntries : [],
    lastUpdated: typeof r.lastUpdated === "string" ? r.lastUpdated : new Date().toISOString(),
  };
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

/** Parse a freeform currency string typed by the user into a number. */
function parseCurrencyInput(raw: string): number {
  const stripped = raw.replace(/[^0-9.]/g, "");
  const n = parseFloat(stripped);
  return isNaN(n) ? 0 : n;
}

function generateId(): string {
  return Math.random().toString(36).slice(2, 9);
}

// ─── Props ─────────────────────────────────────────────────────────────────────

interface BudgetBuilderProps {
  classId: string;
  lessonId: string;
  localWorkspaceOnly?: boolean;
}

// ─── Sub-components ────────────────────────────────────────────────────────────

function SurplusIndicator({
  surplus,
  income,
}: {
  surplus: number;
  income: number;
}) {
  const isPositive = surplus >= 0;
  const isZero = income === 0 && surplus === 0;

  if (isZero) return null;

  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg border p-3",
        isPositive
          ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40"
          : "border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/40",
      )}
    >
      {isPositive ? (
        <TrendingUp className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <TrendingDown className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
      )}
      <div>
        <p
          className={cn(
            "text-sm font-semibold",
            isPositive
              ? "text-emerald-700 dark:text-emerald-300"
              : "text-red-700 dark:text-red-300",
          )}
        >
          {isPositive ? "Surplus" : "Deficit"}: {formatCurrency(Math.abs(surplus))}/mo
        </p>
        <p className="text-xs text-muted-foreground">
          {isPositive ? "You have money left over" : "Spending exceeds income"}
        </p>
      </div>
    </div>
  );
}

function BudgetPieChart({
  categories,
  totalExpenses,
}: {
  categories: BudgetCategory[];
  totalExpenses: number;
}) {
  const slices = categories
    .filter((c) => c.monthlyAmount > 0)
    .map((c, i) => ({ ...c, fill: categoryColor(c, i) }));

  if (slices.length === 0 || totalExpenses === 0) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-dashed bg-muted/30">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Minus className="h-4 w-4" />
          <p className="text-xs">Enter expenses to see breakdown</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      {/* Chart */}
      <div className="h-40 w-full sm:w-40 sm:shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="monthlyAmount"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius="45%"
              outerRadius="75%"
              paddingAngle={2}
            >
              {slices.map((slice) => (
                <Cell key={slice.id} fill={slice.fill} />
              ))}
            </Pie>
            <Tooltip
              formatter={(v: unknown) => [formatCurrency(v as number), "Amount"]}
              contentStyle={{
                fontSize: 11,
                border: "1px solid hsl(var(--border))",
                borderRadius: 6,
                background: "hsl(var(--popover))",
                color: "hsl(var(--popover-foreground))",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      {/* Legend */}
      <div className="flex flex-1 flex-col gap-1.5">
        {slices.map((slice) => (
          <div key={slice.id} className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="inline-block h-2 w-2.5 shrink-0 rounded-sm"
                style={{ background: slice.fill }}
              />
              <span className="truncate text-xs text-foreground/80">{slice.label}</span>
            </div>
            <span className="shrink-0 text-xs font-medium text-foreground">
              {Math.round((slice.monthlyAmount / totalExpenses) * 100)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Currency Input ────────────────────────────────────────────────────────────

function CurrencyInput({
  value,
  onChange,
  placeholder,
  className,
  "aria-label": ariaLabel,
}: {
  value: number;
  onChange: (value: number) => void;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const [inputValue, setInputValue] = React.useState(
    value > 0 ? value.toString() : "",
  );
  const [isFocused, setIsFocused] = React.useState(false);

  // Sync external value changes when not focused
  React.useEffect(() => {
    if (!isFocused) {
      setInputValue(value > 0 ? value.toString() : "");
    }
  }, [value, isFocused]);

  return (
    <div className={cn("relative", className)}>
      <TextInput
        renderLabel={<ScreenReaderContent>{ariaLabel ?? "Amount"}</ScreenReaderContent>}
        renderBeforeInput={<DollarSign className="h-3.5 w-3.5 text-muted-foreground" />}
        inputMode="numeric"
        value={isFocused ? inputValue : value > 0 ? formatCurrency(value).replace("$", "") : ""}
        placeholder={placeholder ?? "0"}
        onFocus={() => {
          setIsFocused(true);
          setInputValue(value > 0 ? value.toString() : "");
        }}
        onChange={(_, v) => {
          setInputValue(v);
          onChange(parseCurrencyInput(v));
        }}
        onBlur={() => {
          setIsFocused(false);
          const parsed = parseCurrencyInput(inputValue);
          onChange(parsed);
          setInputValue(parsed > 0 ? parsed.toString() : "");
        }}
      />
    </div>
  );
}

/**
 * Render the workspace-backed Budget Builder UI for editing a monthly financial plan.
 *
 * Renders controls to edit income and expense categories, computes summary stats (total expenses, surplus/deficit, savings rate), syncs a local draft with the lesson workspace and persists updates, and provides a PDF export action for the current plan.
 *
 * @param classId - Identifier for the class, used when saving/exporting the plan
 * @param lessonId - Identifier for the lesson, used when saving/exporting the plan
 * @returns A React element containing the budget builder interface
 */

function BudgetBuilderInner({ classId, lessonId }: BudgetBuilderProps) {
  const { workspace, saveFinancialPlan, isLoading } = useLessonWorkspace();
  const [isExporting, setIsExporting] = React.useState(false);
  const plan = React.useMemo(
    () => normalizePlan(workspace.financialPlanData),
    [workspace.financialPlanData],
  );

  // Local draft — synced from workspace on load, then managed locally and debounced to workspace
  const [draft, setDraft] = React.useState<FinancialPlan>(plan);
  const initialized = React.useRef(false);

  React.useEffect(() => {
    if (!isLoading && !initialized.current) {
      setDraft(normalizePlan(workspace.financialPlanData));
      initialized.current = true;
    }
  }, [isLoading, workspace.financialPlanData]);

  // Persist on every draft change (saveFinancialPlan is already debounced 5s in the hook)
  React.useEffect(() => {
    if (!initialized.current) return;
    saveFinancialPlan({ ...draft, lastUpdated: new Date().toISOString() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  // ── Derived values ──
  const totalExpenses = draft.categories.reduce(
    (sum: number, cat: BudgetCategory) => sum + (cat.monthlyAmount ?? 0),
    0,
  );
  const surplus = draft.monthlyIncome - totalExpenses;
  const savingsCategory = draft.categories.find(
    (category: BudgetCategory) => category.id === "savings",
  );
  const savingsRate =
    draft.monthlyIncome > 0 && savingsCategory
      ? Math.round((savingsCategory.monthlyAmount / draft.monthlyIncome) * 100)
      : null;

  // ── Handlers ──
  function handleIncomeChange(value: number) {
    setDraft((prev: FinancialPlan) => ({ ...prev, monthlyIncome: value }));
  }

  function handleCategoryAmountChange(id: string, value: number) {
    setDraft((prev: FinancialPlan) => ({
      ...prev,
      categories: prev.categories.map((cat: BudgetCategory) =>
        cat.id === id ? { ...cat, monthlyAmount: value } : cat,
      ),
    }));
  }

  function handleCategoryLabelChange(id: string, label: string) {
    setDraft((prev: FinancialPlan) => ({
      ...prev,
      categories: prev.categories.map((cat: BudgetCategory) =>
        cat.id === id ? { ...cat, label } : cat,
      ),
    }));
  }

  function handleAddCategory() {
    const newCat: BudgetCategory = {
      id: generateId(),
      label: "Other",
      monthlyAmount: 0,
    };
    setDraft((prev: FinancialPlan) => ({
      ...prev,
      categories: [...prev.categories, newCat],
    }));
  }

  /**
   * Remove a category from the current draft financial plan by its id.
   *
   * @param id - The `id` of the category to remove; if no matching category exists, the draft is left unchanged.
   */
  function handleRemoveCategory(id: string) {
    setDraft((prev: FinancialPlan) => ({
      ...prev,
      categories: prev.categories.filter((cat: BudgetCategory) => cat.id !== id),
    }));
  }

  /**
   * Exports the current draft financial plan as a PDF and initiates a browser download.
   *
   * Sends the draft (with an updated `lastUpdated` timestamp) to the server to generate a PDF, starts a download of "budget-plan.pdf" on success, displays a success or error toast based on the outcome, and updates the local exporting state for the duration of the operation.
   */
  async function handleExport() {
    setIsExporting(true);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lessonId}/budget/pdf`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan: { ...draft, lastUpdated: new Date().toISOString() } }),
        },
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => null) as { error?: string } | null;
        throw new Error(errJson?.error ?? "Export failed");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "budget-plan.pdf";
      a.click();
      URL.revokeObjectURL(url);
      toast.success("PDF downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not export PDF. Please try again.");
    } finally {
      setIsExporting(false);
    }
  }

  // ── Loading state ──
  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        <View as="div" height="2rem" width="12rem" background="secondary" borderRadius="medium" />
        <View as="div" height="2.25rem" width="100%" background="secondary" borderRadius="medium" />
        <View as="div" height="10rem" width="100%" background="secondary" borderRadius="medium" />
        <View as="div" height="8rem" width="100%" background="secondary" borderRadius="medium" />
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card text-card-foreground shadow-sm">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-border px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground">Budget Builder</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Plan your monthly budget and track where your money goes.
          </p>
        </div>
        <Button
          color="secondary"
          size="small"
          onClick={handleExport}
          interaction={isExporting ? "disabled" : "enabled"}
          renderIcon={
            isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )
          }
        >
          Export PDF
        </Button>
      </div>

      <div className="space-y-6 p-6">
        {/* Income */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Monthly Income (after tax)
          </label>
          <CurrencyInput
            value={draft.monthlyIncome}
            onChange={handleIncomeChange}
            placeholder="e.g. 3,500"
            aria-label="Monthly income"
            className="max-w-xs"
          />
          {draft.monthlyIncome > 0 && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              ≈ {formatCurrency(draft.monthlyIncome * 12)}/year
            </p>
          )}
        </div>

        <Separator />

        {/* Expense categories */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Monthly Expenses
            </p>
            <p className="text-xs font-semibold text-foreground">
              Total: {formatCurrency(totalExpenses)}
            </p>
          </div>

          <div className="space-y-2">
            {draft.categories.map((cat: BudgetCategory, i: number) => (
              <div key={cat.id} className="flex items-center gap-2">
                {/* Color dot */}
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: categoryColor(cat, i) }}
                />
                {/* Label */}
                <div className="w-28 shrink-0">
                  <TextInput
                    renderLabel={<ScreenReaderContent>{`Category name for ${cat.label}`}</ScreenReaderContent>}
                    value={cat.label}
                    onChange={(_, v) => handleCategoryLabelChange(cat.id, v)}
                  />
                </div>
                {/* Amount */}
                <CurrencyInput
                  value={cat.monthlyAmount}
                  onChange={(v) => handleCategoryAmountChange(cat.id, v)}
                  aria-label={`${cat.label} monthly amount`}
                  className="flex-1"
                />
                {/* Remove — only if not a preset */}
                {!PRESET_CATEGORIES.some((p) => p.id === cat.id) && (
                  <IconButton
                    screenReaderLabel={`Remove ${cat.label}`}
                    withBackground={false}
                    withBorder={false}
                    size="small"
                    onClick={() => handleRemoveCategory(cat.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                )}
              </div>
            ))}
          </div>

          <Button
            color="secondary"
            withBackground={false}
            size="small"
            margin="small 0 0 0"
            onClick={handleAddCategory}
            renderIcon={<PlusCircle className="h-3.5 w-3.5" />}
          >
            Add category
          </Button>
        </div>

        <Separator />

        {/* Summary stats */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Income
            </p>
            <p className="mt-1 text-sm font-bold text-foreground">
              {formatCurrency(draft.monthlyIncome)}
            </p>
            <p className="text-[10px] text-muted-foreground">per month</p>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Expenses
            </p>
            <p className="mt-1 text-sm font-bold text-foreground">
              {formatCurrency(totalExpenses)}
            </p>
            <p className="text-[10px] text-muted-foreground">per month</p>
          </div>
          {savingsRate !== null && (
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Savings Rate
              </p>
              <p className="mt-1 text-sm font-bold text-foreground">{savingsRate}%</p>
              <p className="text-[10px] text-muted-foreground">of income</p>
            </div>
          )}
        </div>

        {/* Surplus / deficit indicator */}
        <SurplusIndicator surplus={surplus} income={draft.monthlyIncome} />

        <Separator />

        {/* Pie chart — only rendered when scrolled into view */}
        <ChartSection>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Spending Breakdown
          </p>
          <BudgetPieChart categories={draft.categories} totalExpenses={totalExpenses} />
        </ChartSection>
      </div>

      {/* Footer */}
      <div className="border-t border-border px-6 py-3">
        <p className="text-xs text-muted-foreground">
          Last updated: {new Date(draft.lastUpdated).toLocaleDateString()}
        </p>
      </div>
    </div>
  );
}

/**
 * Render the Budget Builder UI and choose the appropriate lesson workspace scope.
 *
 * Renders the BudgetBuilderInner component wrapped in:
 * - a local LessonWorkspaceLocalProvider when `localWorkspaceOnly` is `true`,
 * - the existing parent workspace when one is present,
 * - otherwise a new LessonWorkspaceProvider scoped by `classId` and `lessonId`.
 *
 * @param classId - Identifier for the class whose lesson workspace to use
 * @param lessonId - Identifier for the lesson whose workspace to use
 * @param localWorkspaceOnly - If `true`, force using an isolated local workspace provider instead of any parent workspace
 * @returns The Budget Builder React element wrapped in the selected workspace provider
 */

export function BudgetBuilder({ classId, lessonId, localWorkspaceOnly = false }: BudgetBuilderProps) {
  const parentWorkspace = useOptionalLessonWorkspace();
  const inner = <BudgetBuilderInner classId={classId} lessonId={lessonId} />;

  if (localWorkspaceOnly) {
    return (
      <LessonWorkspaceLocalProvider classId={classId} lessonId={lessonId}>
        {inner}
      </LessonWorkspaceLocalProvider>
    );
  }

  if (parentWorkspace !== undefined) {
    return inner;
  }

  return (
    <LessonWorkspaceProvider
      key={`${classId}:${lessonId}`}
      classId={classId}
      lessonId={lessonId}
    >
      {inner}
    </LessonWorkspaceProvider>
  );
}
