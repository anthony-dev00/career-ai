"use client";

import Link from "next/link";
import {
  Badge,
  Button,
  Flex,
  Heading,
  Pill,
  ProgressBar,
  Text,
  View,
} from "@instructure/ui";
import { AiModulesInstUIProvider } from "@/components/ai-modules/AiModulesInstUIProvider";
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
} from "lucide-react";

import { cn } from "@/lib/utils";

/* ─── Public types ─────────────────────────────────────────────── */

export type ResultsHeaderAction = {
  label: string;
  href: string;
  variant?: "primary" | "secondary";
};

export type ResultsKpi = {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "good" | "warn" | "neutral";
};

/* ─── Header ───────────────────────────────────────────────────── */

const STATUS_PILL_COLOR: Record<"good" | "warn" | "neutral", "success" | "danger" | "primary"> = {
  good: "success",
  warn: "danger",
  neutral: "primary",
};

export function ResultsHeader({
  eyebrow,
  title,
  meta,
  status,
  actions,
  backHref,
  backLabel = "Back to overview",
}: {
  eyebrow?: string;
  title: string;
  meta?: React.ReactNode;
  status?: { label: string; tone?: "good" | "warn" | "neutral" };
  actions?: ResultsHeaderAction[];
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <View as="header" display="block">
      {backHref ? (
        <View as="div" margin="0 0 small 0">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280] transition-colors hover:text-[#2D3B45]"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            {backLabel}
          </Link>
        </View>
      ) : null}
      <Flex
        justifyItems="space-between"
        alignItems="start"
        gap="medium"
        wrap="wrap"
      >
        <Flex.Item shouldGrow shouldShrink>
          {eyebrow ? (
            <View as="div" margin="0 0 xxx-small 0">
              <Text
                size="x-small"
                weight="weightImportant"
                color="secondary"
                transform="uppercase"
              >
                {eyebrow}
              </Text>
            </View>
          ) : null}
          <Flex alignItems="center" gap="small" wrap="wrap">
            <Flex.Item>
              <Heading variant="titlePageDesktop" level="h1">
                {title}
              </Heading>
            </Flex.Item>
            {status ? (
              <Flex.Item>
                <Pill color={STATUS_PILL_COLOR[status.tone ?? "neutral"]}>
                  {status.label}
                </Pill>
              </Flex.Item>
            ) : null}
          </Flex>
          {meta ? (
            <View as="div" margin="x-small 0 0 0">
              <Text size="small" color="secondary">
                {meta}
              </Text>
            </View>
          ) : null}
        </Flex.Item>
        {actions && actions.length > 0 ? (
          <Flex.Item>
            <Flex gap="x-small" wrap="wrap">
              {actions.map((a) => (
                <Flex.Item key={a.label}>
                  <Button
                    color={a.variant === "secondary" ? "secondary" : "primary"}
                    href={a.href}
                  >
                    {a.label}
                  </Button>
                </Flex.Item>
              ))}
            </Flex>
          </Flex.Item>
        ) : null}
      </Flex>
    </View>
  );
}

/* ─── Verdict ──────────────────────────────────────────────────── */

export function ResultsVerdict({
  score,
  outOf = 100,
  verdict,
  helper,
  delta,
}: {
  score: number | null;
  outOf?: number;
  verdict: string;
  helper?: string;
  delta?: { direction: "up" | "down" | "flat"; label: string };
}) {
  const DeltaIcon =
    delta?.direction === "up"
      ? ArrowUpRight
      : delta?.direction === "down"
        ? ArrowDownRight
        : Minus;
  const deltaTone =
    delta?.direction === "up"
      ? "success"
      : delta?.direction === "down"
        ? "danger"
        : "secondary";
  return (
    <View
      as="section"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="medium"
    >
      <Flex alignItems="end" gap="small" wrap="wrap">
        <Flex.Item>
          <span className="text-[56px] font-semibold leading-none tracking-tight text-[#2D3B45]">
            {score === null ? "—" : score}
          </span>
        </Flex.Item>
        {score !== null ? (
          <Flex.Item>
            <View as="div" margin="0 0 small 0">
              <Text size="medium" color="secondary">
                /{outOf}
              </Text>
            </View>
          </Flex.Item>
        ) : null}
        {delta ? (
          <Flex.Item>
            <View as="div" margin="0 0 small 0">
              <Text color={deltaTone}>
                <span className="inline-flex items-center gap-0.5">
                  <DeltaIcon className="size-4" aria-hidden />
                  {delta.label}
                </span>
              </Text>
            </View>
          </Flex.Item>
        ) : null}
      </Flex>
      <View as="div" margin="small 0 0 0">
        <Heading variant="titleCardRegular" level="h2">
          {verdict}
        </Heading>
        {helper ? (
          <View as="div" margin="xx-small 0 0 0">
            <Text size="small" color="secondary">
              {helper}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/* ─── KpiRow ───────────────────────────────────────────────────── */

const KPI_TONE: Record<"good" | "warn" | "neutral", "success" | "danger" | "primary"> = {
  good: "success",
  warn: "danger",
  neutral: "primary",
};

export function ResultsKpiRow({ kpis }: { kpis: ResultsKpi[] }) {
  if (kpis.length === 0) return null;
  return (
    <View
      as="div"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
    >
      <div
        className={cn(
          "grid",
          kpis.length === 2 && "grid-cols-2",
          kpis.length === 3 && "grid-cols-1 sm:grid-cols-3",
          kpis.length === 4 && "grid-cols-2 lg:grid-cols-4",
          kpis.length >= 5 && "grid-cols-2 lg:grid-cols-5",
        )}
      >
        {kpis.map((k, idx) => (
          <View
            key={k.label}
            as="div"
            padding="medium"
            borderWidth={idx < kpis.length - 1 ? "0 small 0 0" : "0"}
            borderColor="primary"
          >
            <Text
              size="x-small"
              weight="weightImportant"
              color="secondary"
              transform="uppercase"
            >
              {k.label}
            </Text>
            <View as="div" margin="x-small 0 xx-small 0">
              <Heading
                variant="titleCardRegular"
                level="h3"
                color={KPI_TONE[k.tone ?? "neutral"] as "primary"}
              >
                {k.value}
              </Heading>
            </View>
            {k.hint ? (
              <Text size="small" color="secondary">
                {k.hint}
              </Text>
            ) : null}
          </View>
        ))}
      </div>
    </View>
  );
}

/* ─── Section ─────────────────────────────────────────────────── */

export function ResultsSection({
  title,
  description,
  action,
  children,
  padded = true,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  padded?: boolean;
}) {
  return (
    <View
      as="section"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
    >
      <View
        as="div"
        padding="medium medium small medium"
        borderWidth="0 0 small 0"
        borderColor="primary"
      >
        <Flex justifyItems="space-between" alignItems="start" gap="medium">
          <Flex.Item shouldShrink shouldGrow>
            <Heading variant="titleCardSection" level="h2">
              {title}
            </Heading>
            {description ? (
              <View as="div" margin="xx-small 0 0 0">
                <Text size="small" color="secondary">
                  {description}
                </Text>
              </View>
            ) : null}
          </Flex.Item>
          {action ? <Flex.Item>{action}</Flex.Item> : null}
        </Flex>
      </View>
      <View as="div" padding={padded ? "medium" : "0"}>
        {children}
      </View>
    </View>
  );
}

/* ─── Bars (with optional inline comment) ──────────────────────── */

const STATUS_METER: Record<"strong" | "watch" | "focus", "success" | "alert" | "danger"> = {
  strong: "success",
  watch: "alert",
  focus: "danger",
};

export function ResultsBars({
  rows,
}: {
  rows: Array<{
    label: string;
    score: number;
    max?: number;
    comment?: string;
  }>;
}) {
  return (
    <ul className="divide-y divide-[#E8EAEC] -my-2">
      {rows.map((r) => {
        const max = r.max ?? 100;
        const status =
          r.score >= 70 ? "strong" : r.score >= 45 ? "watch" : "focus";
        return (
          <li key={r.label} className="py-3">
            <Flex alignItems="center" gap="medium">
              <Flex.Item size="11rem">
                <Text size="small" weight="weightImportant">
                  {r.label}
                </Text>
              </Flex.Item>
              <Flex.Item shouldGrow shouldShrink>
                <ProgressBar
                  screenReaderLabel={`${r.label} progress`}
                  valueNow={r.score}
                  valueMax={max}
                  size="x-small"
                  meterColor={STATUS_METER[status]}
                />
              </Flex.Item>
              <Flex.Item>
                <Text size="small" weight="weightImportant">
                  {Math.round(r.score)}
                  {max !== 100 ? (
                    <Text size="small" color="secondary">
                      /{max}
                    </Text>
                  ) : null}
                </Text>
              </Flex.Item>
            </Flex>
            {r.comment ? (
              <View as="div" margin="xx-small 0 0 0" padding="0 0 0 12rem">
                <Text size="small" color="secondary">
                  {r.comment}
                </Text>
              </View>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/* ─── CoachTakeaway ────────────────────────────────────────────── */

export function ResultsCoachTakeaway({ bullets }: { bullets: string[] }) {
  if (bullets.length === 0) return null;
  return (
    <View
      as="section"
      background="secondary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="medium"
    >
      <Text
        size="x-small"
        weight="weightImportant"
        color="secondary"
        transform="uppercase"
      >
        Coach takeaway
      </Text>
      <View as="div" margin="small 0 0 0">
        <ul className="space-y-2">
          {bullets.map((b, i) => (
            <li key={i} className="flex gap-3">
              <span className="select-none text-[#0056D2]" aria-hidden>
                →
              </span>
              <Text>{b}</Text>
            </li>
          ))}
        </ul>
      </View>
    </View>
  );
}

/* ─── Footer ───────────────────────────────────────────────────── */

export function ResultsFooter({
  primary,
  secondary,
}: {
  primary: { label: string; href: string };
  secondary?: { label: string; href: string };
}) {
  return (
    <View
      as="section"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="medium"
    >
      <Flex
        justifyItems="space-between"
        alignItems="center"
        gap="medium"
        wrap="wrap"
      >
        <Flex.Item shouldGrow shouldShrink>
          <Text size="small" color="secondary">
            Want another shot? Insights compound — the next run will recalibrate
            your overview.
          </Text>
        </Flex.Item>
        <Flex.Item>
          <Flex gap="x-small" wrap="wrap">
            {secondary ? (
              <Flex.Item>
                <Button color="secondary" href={secondary.href}>
                  {secondary.label}
                </Button>
              </Flex.Item>
            ) : null}
            <Flex.Item>
              <Button color="primary" href={primary.href}>
                {primary.label}
              </Button>
            </Flex.Item>
          </Flex>
        </Flex.Item>
      </Flex>
    </View>
  );
}

/* ─── KeyValueGrid ─────────────────────────────────────────────── */

export function KeyValueGrid({
  rows,
  columns = 2,
}: {
  rows: Array<{ label: string; value: React.ReactNode; helper?: string }>;
  columns?: 1 | 2 | 3;
}) {
  if (rows.length === 0) return null;
  return (
    <dl
      className={cn(
        "grid gap-x-8 gap-y-4",
        columns === 1 && "grid-cols-1",
        columns === 2 && "grid-cols-1 md:grid-cols-2",
        columns === 3 && "grid-cols-1 md:grid-cols-2 lg:grid-cols-3",
      )}
    >
      {rows.map((r, i) => (
        <div key={i} className="min-w-0">
          <dt>
            <Text
              size="x-small"
              weight="weightImportant"
              color="secondary"
              transform="uppercase"
            >
              {r.label}
            </Text>
          </dt>
          <dd className="mt-1">
            <Text>{r.value}</Text>
          </dd>
          {r.helper ? (
            <View as="div" margin="xxx-small 0 0 0">
              <Text size="small" color="secondary">
                {r.helper}
              </Text>
            </View>
          ) : null}
        </div>
      ))}
    </dl>
  );
}

/* ─── Tabs (URL-routed; Link anchors styled to match InstUI) ──── */

export function ResultsTabs({
  tabs,
  active,
  baseHref,
  params,
}: {
  tabs: Array<{ id: string; label: string; count?: number }>;
  active: string;
  baseHref: string;
  params?: Record<string, string | undefined>;
}) {
  return (
    <View as="nav" borderWidth="0 0 small 0" borderColor="primary">
      <div className="flex flex-wrap gap-6" role="tablist">
        {tabs.map((t) => {
          const isActive = t.id === active;
          const search = new URLSearchParams();
          if (params) {
            for (const [k, v] of Object.entries(params)) {
              if (typeof v === "string" && v.length > 0) search.set(k, v);
            }
          }
          search.set("tab", t.id);
          const href = `${baseHref}?${search.toString()}`;
          return (
            <Link
              key={t.id}
              href={href}
              aria-selected={isActive}
              aria-current={isActive ? "page" : undefined}
              role="tab"
              scroll={false}
              className={cn(
                "relative -mb-px px-1 pb-3 pt-2 transition-colors",
                isActive
                  ? "after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#0056D2]"
                  : "",
              )}
            >
              <Flex alignItems="center" gap="xx-small" display="inline-flex">
                <Flex.Item>
                  <Text
                    weight="weightImportant"
                    color={isActive ? "primary" : "secondary"}
                  >
                    {t.label}
                  </Text>
                </Flex.Item>
                {typeof t.count === "number" ? (
                  <Flex.Item>
                    <Badge
                      type="count"
                      count={t.count}
                      countUntil={1000}
                      standalone
                      variant="primary"
                    />
                  </Flex.Item>
                ) : null}
              </Flex>
            </Link>
          );
        })}
      </div>
    </View>
  );
}

/* ─── Shell ────────────────────────────────────────────────────── */

export function ResultsShell({
  children,
  variant = "page",
}: {
  children: React.ReactNode;
  /**
   * "page"      — fills the viewport with `min-h-screen`. The dashboard
   *               scrolls. Used by CV + Speech results pages.
   * "contained" — fills its flex parent and scrolls itself. Used by Work
   *               Simulation results where the page is rendered INSIDE a
   *               sidebar+top-bar shell that already constrains height.
   */
  variant?: "page" | "contained";
}) {
  const outer =
    variant === "contained"
      ? "h-full w-full overflow-y-auto bg-[#F6F7F9]"
      : "min-h-screen bg-[#F6F7F9]";
  return (
    <AiModulesInstUIProvider>
      <div className={outer}>
        <div className="mx-auto max-w-[1500px] space-y-6 px-4 pb-20 pt-10 md:px-6 lg:px-8">
          {children}
        </div>
      </div>
    </AiModulesInstUIProvider>
  );
}

/* ─── Verdict helper (unchanged) ───────────────────────────────── */

export function deriveResultsVerdict(args: {
  score: number | null;
  delta: number | null;
  module: "cv" | "interview" | "speech" | "simulations";
  firstRun: boolean;
  strongest?: string;
  weakest?: string;
}): { verdict: string; helper: string } {
  const { score, delta, module, firstRun, strongest, weakest } = args;
  if (score === null) {
    return {
      verdict: "Scoring still in progress.",
      helper: "Come back in a minute — analysis is finishing up.",
    };
  }
  if (firstRun) {
    if (score >= 80) {
      return {
        verdict: "Strong start.",
        helper: `Baseline set${strongest ? ` — ${strongest} stood out` : ""}. Two more runs and your trend stabilises.`,
      };
    }
    return {
      verdict: "Baseline set.",
      helper: `First ${moduleArtifact(module)} on file${weakest ? `. Biggest gap: ${weakest}` : ""}.`,
    };
  }
  const trend = delta === null ? 0 : delta > 2 ? 1 : delta < -2 ? -1 : 0;
  if (score >= 80) {
    if (trend >= 0) {
      return {
        verdict: "Sharpest run yet.",
        helper: `${strongest ? `${strongest} carried it.` : ""} Lock the rhythm in.`.trim(),
      };
    }
    return {
      verdict: "Still strong, slight dip.",
      helper: `${weakest ? `${weakest} pulled the average down — drill it before next run.` : "Check the breakdown for the dip."}`,
    };
  }
  if (score >= 60) {
    if (trend > 0)
      return {
        verdict: "Better than your last.",
        helper: `${strongest ? `${strongest} moved up.` : ""} Keep stacking reps.`.trim(),
      };
    if (trend < 0)
      return {
        verdict: "Lost ground here.",
        helper: `${weakest ? `${weakest} regressed — see the breakdown.` : ""}`.trim(),
      };
    return {
      verdict: "Solid middle ground.",
      helper: `${weakest ? `Push ${weakest} up to break the plateau.` : ""}`.trim(),
    };
  }
  if (trend > 0)
    return {
      verdict: "Climbing back.",
      helper: "Recovery starts somewhere. Run a focused practice next.",
    };
  return {
    verdict: "Needs attention.",
    helper: `${weakest ? `Focus all reps on ${weakest} this week.` : "Pick the lowest dimension and drill."}`.trim(),
  };
}

function moduleArtifact(module: "cv" | "interview" | "speech" | "simulations"): string {
  switch (module) {
    case "cv":
      return "CV revision";
    case "interview":
      return "interview";
    case "speech":
      return "speech run";
    case "simulations":
      return "simulation";
  }
}
