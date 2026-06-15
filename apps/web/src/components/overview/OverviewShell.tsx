"use client";

import Link from "next/link";
import {
  Alert,
  Billboard,
  Button,
  Flex,
  Heading,
  Pill,
  ProgressBar,
  Tag,
  Text,
  View,
} from "@instructure/ui";
import { AiModulesInstUIProvider } from "@/components/ai-modules/AiModulesInstUIProvider";
import {
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

import { cn } from "@/lib/utils";

/* ─── Public types (stable API for callers) ──────────────────────── */

export type Kpi = {
  label: string;
  value: string | number;
  suffix?: string;
  delta?: { direction: "up" | "down" | "flat"; label: string };
  hint?: string;
};

export type TrendPoint = {
  date: string;
  score: number | null;
  label?: string;
};

export type DimensionRow = {
  label: string;
  score: number;
  max?: number;
  status?: "strong" | "watch" | "focus";
};

export type RecentSession = {
  id: string;
  title: string;
  subtitle?: string;
  date: string;
  score: number | null;
  status?: string;
  href: string;
};

export type CoachItem = {
  text: string;
  meta?: string;
};

export type Recommendation = {
  id: string;
  title: string;
  detail?: string;
  priority?: "high" | "medium" | "low";
  effort?: "quick" | "moderate" | "deep";
  href?: string;
};

export type CadenceDay = {
  date: string;
  count: number;
};

export type SectionHeader = {
  title: string;
  subtitle?: string;
};

/* ─── Section ─────────────────────────────────────────────────────── */

export function Section({
  title,
  description,
  action,
  children,
  className,
  padded = true,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <View
      as="section"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      className={className}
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

/* ─── KpiRow ──────────────────────────────────────────────────────── */

export function KpiRow({ kpis }: { kpis: Kpi[] }) {
  if (!kpis.length) return null;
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
          <KpiTile
            key={k.label}
            kpi={k}
            isLast={idx === kpis.length - 1}
            showRightBorder={idx < kpis.length - 1}
          />
        ))}
      </div>
    </View>
  );
}

function KpiTile({
  kpi,
  showRightBorder,
}: {
  kpi: Kpi;
  isLast?: boolean;
  showRightBorder?: boolean;
}) {
  const DeltaIcon =
    kpi.delta?.direction === "up"
      ? ArrowUpRight
      : kpi.delta?.direction === "down"
        ? ArrowDownRight
        : Minus;
  const deltaTone =
    kpi.delta?.direction === "up"
      ? "success"
      : kpi.delta?.direction === "down"
        ? "danger"
        : "secondary";
  return (
    <View
      as="div"
      padding="medium"
      borderWidth={showRightBorder ? "0 small 0 0" : "0"}
      borderColor="primary"
    >
      <Text size="x-small" weight="weightImportant" color="secondary" transform="uppercase">
        {kpi.label}
      </Text>
      <View as="div" margin="x-small 0 xx-small 0">
        <Flex alignItems="end" gap="x-small">
          <Flex.Item>
            <Heading variant="titleCardLarge" level="h3">
              {kpi.value}
            </Heading>
          </Flex.Item>
          {kpi.suffix ? (
            <Flex.Item>
              <View as="div" margin="0 0 xxx-small 0">
                <Text size="small" color="secondary">
                  {kpi.suffix}
                </Text>
              </View>
            </Flex.Item>
          ) : null}
        </Flex>
      </View>
      <Flex alignItems="center" gap="x-small">
        {kpi.delta ? (
          <Flex.Item>
            <Text size="small" color={deltaTone}>
              <span className="inline-flex items-center gap-0.5">
                <DeltaIcon className="size-3" aria-hidden />
                {kpi.delta.label}
              </span>
            </Text>
          </Flex.Item>
        ) : null}
        {kpi.hint ? (
          <Flex.Item>
            <Text size="small" color="secondary">
              {kpi.hint}
            </Text>
          </Flex.Item>
        ) : null}
      </Flex>
    </View>
  );
}

/* ─── TrendCard ────────────────────────────────────────────────────
 * Recharts has no InstUI counterpart; we keep the SVG chart inside
 * a Section. Theme strokes use InstUI's Canvas palette (#0056D2 etc).
 */

export function TrendCard({
  title,
  description,
  data,
  unit = "score",
}: {
  title: string;
  description?: string;
  data: TrendPoint[];
  unit?: string;
}) {
  const points = data.filter((d) => d.score !== null) as Array<
    TrendPoint & { score: number }
  >;
  if (!points.length) {
    return (
      <Section title={title} description={description}>
        <Text size="small" color="secondary">
          Not enough data yet — complete a couple of runs to see the trend.
        </Text>
      </Section>
    );
  }
  return (
    <Section title={title} description={description}>
      <div className="h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={points}
            margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
          >
            <CartesianGrid stroke="#E8EAEC" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: "#6B7280", fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: "#C7CDD1" }}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tick={{ fill: "#6B7280", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={28}
            />
            <Tooltip
              cursor={{ stroke: "#C7CDD1", strokeDasharray: "3 3" }}
              contentStyle={{
                backgroundColor: "white",
                border: "1px solid #C7CDD1",
                borderRadius: 4,
                fontSize: 12,
                padding: "8px 10px",
              }}
              labelStyle={{ color: "#2D3B45", fontWeight: 600 }}
              formatter={(value: number) => [`${value}`, unit]}
            />
            <Line
              type="monotone"
              dataKey="score"
              stroke="#0056D2"
              strokeWidth={2}
              dot={{ fill: "#0056D2", r: 3, strokeWidth: 0 }}
              activeDot={{ r: 5, fill: "#0056D2", strokeWidth: 0 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Section>
  );
}

/* ─── DimensionsCard ───────────────────────────────────────────────
 * Each row = label + InstUI ProgressBar (with meterColor by status) + value.
 */

const STATUS_METER_COLOR: Record<
  NonNullable<DimensionRow["status"]>,
  "success" | "alert" | "danger"
> = {
  strong: "success",
  watch: "alert",
  focus: "danger",
};

export function DimensionsCard({
  title,
  description,
  rows,
}: {
  title: string;
  description?: string;
  rows: DimensionRow[];
}) {
  if (!rows.length) {
    return (
      <Section title={title} description={description}>
        <Text size="small" color="secondary">
          No data yet.
        </Text>
      </Section>
    );
  }
  return (
    <Section title={title} description={description}>
      <ul className="divide-y divide-[#E8EAEC] -my-2">
        {rows.map((r) => {
          const max = r.max ?? 100;
          const meterColor = r.status ? STATUS_METER_COLOR[r.status] : "info";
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
                    meterColor={meterColor}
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
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/* ─── RecentSessionsCard ───────────────────────────────────────────
 * Next/link wrapper around InstUI Flex rows. We can't put a button inside
 * a Link, so we use an anchor with hover bg via the cn helper for affordance.
 */

export function RecentSessionsCard({
  title = "Recent Sessions",
  description,
  sessions,
  emptyLabel = "No sessions yet.",
  emptyAction,
}: {
  title?: string;
  description?: string;
  sessions: RecentSession[];
  emptyLabel?: string;
  emptyAction?: React.ReactNode;
}) {
  if (!sessions.length) {
    return (
      <Section title={title} description={description}>
        <Flex alignItems="center" justifyItems="space-between" gap="medium">
          <Flex.Item shouldGrow>
            <Text size="small" color="secondary">
              {emptyLabel}
            </Text>
          </Flex.Item>
          {emptyAction ? <Flex.Item>{emptyAction}</Flex.Item> : null}
        </Flex>
      </Section>
    );
  }
  return (
    <Section title={title} description={description} padded={false}>
      <ul className="divide-y divide-[#E8EAEC]">
        {sessions.map((s) => (
          <li key={s.id}>
            <Link
              href={s.href}
              className="block transition-colors hover:bg-[#F5F5F5] focus-visible:bg-[#F5F5F5] focus-visible:outline-none"
            >
              <View as="div" padding="small medium">
                <Flex alignItems="center" gap="medium">
                  <Flex.Item shouldGrow shouldShrink>
                    <Text weight="weightImportant">{s.title}</Text>
                    <View as="div" margin="xxx-small 0 0 0">
                      <Text size="small" color="secondary">
                        {s.date}
                        {s.subtitle ? ` · ${s.subtitle}` : ""}
                        {s.status ? ` · ${s.status}` : ""}
                      </Text>
                    </View>
                  </Flex.Item>
                  <Flex.Item>
                    <Flex alignItems="center" gap="x-small">
                      <Flex.Item>
                        <Text weight="weightImportant">
                          {s.score === null ? "—" : Math.round(s.score)}
                          {s.score !== null ? (
                            <Text size="small" color="secondary">
                              /100
                            </Text>
                          ) : null}
                        </Text>
                      </Flex.Item>
                      <Flex.Item>
                        <ArrowUpRight
                          className="size-4 text-[#6B7280]"
                          aria-hidden
                        />
                      </Flex.Item>
                    </Flex>
                  </Flex.Item>
                </Flex>
              </View>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ─── OverviewShell ─────────────────────────────────────────────── */

export function OverviewShell({
  kpis,
  children,
}: {
  kpis?: Kpi[];
  children: React.ReactNode;
}) {
  // Wrap in provider so the shell works whether or not an upstream layout
  // already brought one. Nested InstUISettingsProviders are safe; inner wins.
  return (
    <AiModulesInstUIProvider>
      <div className="space-y-5">
        {kpis && kpis.length > 0 ? <KpiRow kpis={kpis} /> : null}
        {children}
      </div>
    </AiModulesInstUIProvider>
  );
}

/* ─── Hero ──────────────────────────────────────────────────────── */

export function Hero({
  score,
  verdict,
  helper,
  sideKpis,
  delta,
}: {
  score: number | null;
  verdict: string;
  helper?: string;
  delta?: { direction: "up" | "down" | "flat"; label: string };
  sideKpis?: Kpi[];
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
    >
      <div className="grid lg:grid-cols-[minmax(280px,360px)_1fr]">
        <View
          as="div"
          padding="medium"
          borderWidth="0 0 small 0"
          borderColor="primary"
        >
          <Text
            size="x-small"
            weight="weightImportant"
            color="secondary"
            transform="uppercase"
          >
            Overall readiness
          </Text>
          <View as="div" margin="x-small 0 0 0">
            <Flex alignItems="end" gap="x-small">
              <Flex.Item>
                <Heading variant="titlePageDesktop" level="h2">
                  {score === null ? "—" : score}
                </Heading>
              </Flex.Item>
              {score !== null ? (
                <Flex.Item>
                  <View as="div" margin="0 0 small 0">
                    <Text size="medium" color="secondary">
                      /100
                    </Text>
                  </View>
                </Flex.Item>
              ) : null}
              {delta ? (
                <Flex.Item>
                  <View as="div" margin="0 0 small 0">
                    <Text size="small" color={deltaTone}>
                      <span className="inline-flex items-center gap-0.5">
                        <DeltaIcon className="size-3.5" aria-hidden />
                        {delta.label}
                      </span>
                    </Text>
                  </View>
                </Flex.Item>
              ) : null}
            </Flex>
          </View>
          <View as="div" margin="medium 0 0 0">
            <Heading variant="titleCardRegular" level="h3">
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
        {sideKpis && sideKpis.length > 0 ? (
          <div
            className={cn(
              "grid",
              sideKpis.length === 2 && "grid-cols-2",
              sideKpis.length === 3 && "grid-cols-3",
              sideKpis.length >= 4 && "grid-cols-2 lg:grid-cols-4",
            )}
          >
            {sideKpis.map((k, idx) => (
              <KpiTile
                key={k.label}
                kpi={k}
                showRightBorder={idx < sideKpis.length - 1}
              />
            ))}
          </div>
        ) : null}
      </div>
    </View>
  );
}

/* ─── ActiveRunCallout ─── now real InstUI Alert ──────────────────── */

export function ActiveRunCallout({
  title,
  description,
  href,
  cta = "Open",
  tone = "info",
}: {
  title: string;
  description: string;
  href: string;
  cta?: string;
  tone?: "info" | "warn";
}) {
  return (
    <Alert
      variant={tone === "warn" ? "warning" : "info"}
      hasShadow={false}
      margin="0"
    >
      <Flex
        alignItems="center"
        justifyItems="space-between"
        gap="medium"
        wrap="wrap"
      >
        <Flex.Item shouldGrow shouldShrink>
          <Text weight="weightImportant">{title}</Text>
          <View as="div" margin="xxx-small 0 0 0">
            <Text size="small">{description}</Text>
          </View>
        </Flex.Item>
        <Flex.Item>
          <Button color="secondary" size="small" href={href}>
            {cta}
          </Button>
        </Flex.Item>
      </Flex>
    </Alert>
  );
}

/* ─── CoachPanel ─────────────────────────────────────────────────── */

export function CoachPanel({
  title = "Coach signal",
  description,
  wins,
  focus,
}: {
  title?: string;
  description?: string;
  wins: CoachItem[];
  focus: CoachItem[];
}) {
  if (wins.length === 0 && focus.length === 0) return null;
  return (
    <Section title={title} description={description}>
      <div className="grid gap-6 md:grid-cols-2">
        <View as="div">
          <Flex alignItems="center" gap="x-small">
            <Flex.Item>
              <CheckCircle2 className="size-3.5 text-[#0B7B3E]" aria-hidden />
            </Flex.Item>
            <Flex.Item>
              <Text
                size="x-small"
                weight="weightImportant"
                color="success"
                transform="uppercase"
              >
                What&apos;s working
              </Text>
            </Flex.Item>
          </Flex>
          <View as="div" margin="small 0 0 0">
            <ul className="space-y-2.5">
              {wins.length === 0 ? (
                <li>
                  <Text size="small" color="secondary">
                    Keep practising — wins show up after a couple of runs.
                  </Text>
                </li>
              ) : (
                wins.map((w, i) => (
                  <li key={i}>
                    <Text size="small">{w.text}</Text>
                    {w.meta ? (
                      <Text size="small" color="secondary">
                        {" "}
                        · {w.meta}
                      </Text>
                    ) : null}
                  </li>
                ))
              )}
            </ul>
          </View>
        </View>
        <View as="div">
          <Flex alignItems="center" gap="x-small">
            <Flex.Item>
              <AlertCircle className="size-3.5 text-[#C7000A]" aria-hidden />
            </Flex.Item>
            <Flex.Item>
              <Text
                size="x-small"
                weight="weightImportant"
                color="danger"
                transform="uppercase"
              >
                Where to focus next
              </Text>
            </Flex.Item>
          </Flex>
          <View as="div" margin="small 0 0 0">
            <ul className="space-y-2.5">
              {focus.length === 0 ? (
                <li>
                  <Text size="small" color="secondary">
                    No urgent gaps yet. Aim higher on your weakest dimension.
                  </Text>
                </li>
              ) : (
                focus.map((f, i) => (
                  <li key={i}>
                    <Text size="small">{f.text}</Text>
                    {f.meta ? (
                      <Text size="small" color="secondary">
                        {" "}
                        · {f.meta}
                      </Text>
                    ) : null}
                  </li>
                ))
              )}
            </ul>
          </View>
        </View>
      </div>
    </Section>
  );
}

/* ─── RecommendationsCard ────────────────────────────────────────── */

const PRIORITY_PILL_COLOR: Record<
  NonNullable<Recommendation["priority"]>,
  "danger" | "warning" | "info"
> = {
  high: "danger",
  medium: "warning",
  low: "info",
};

export function RecommendationsCard({
  title = "Do these next",
  description,
  items,
}: {
  title?: string;
  description?: string;
  items: Recommendation[];
}) {
  if (items.length === 0) return null;
  return (
    <Section title={title} description={description}>
      <ol className="space-y-3">
        {items.map((rec, idx) => {
          const content = (
            <Flex alignItems="start" gap="small">
              <Flex.Item>
                <View
                  as="span"
                  display="inline-block"
                  background="secondary"
                  borderWidth="small"
                  borderColor="primary"
                  borderRadius="circle"
                  padding="xx-small x-small"
                  textAlign="center"
                  minWidth="1.5rem"
                >
                  <Text size="x-small" weight="weightImportant">
                    {idx + 1}
                  </Text>
                </View>
              </Flex.Item>
              <Flex.Item shouldShrink shouldGrow>
                <Flex alignItems="center" gap="x-small" wrap="wrap">
                  <Flex.Item>
                    <Text weight="weightImportant">{rec.title}</Text>
                  </Flex.Item>
                  {rec.priority ? (
                    <Flex.Item>
                      <Pill color={PRIORITY_PILL_COLOR[rec.priority]}>
                        {rec.priority}
                      </Pill>
                    </Flex.Item>
                  ) : null}
                  {rec.effort ? (
                    <Flex.Item>
                      <Tag text={rec.effort} size="small" />
                    </Flex.Item>
                  ) : null}
                </Flex>
                {rec.detail ? (
                  <View as="div" margin="xx-small 0 0 0">
                    <Text size="small" color="secondary">
                      {rec.detail}
                    </Text>
                  </View>
                ) : null}
              </Flex.Item>
            </Flex>
          );
          return (
            <li key={rec.id}>
              {rec.href ? (
                <Link
                  href={rec.href}
                  className="-mx-2 block rounded-md px-2 py-2 transition-colors hover:bg-[#F5F5F5] focus-visible:bg-[#F5F5F5] focus-visible:outline-none"
                >
                  {content}
                </Link>
              ) : (
                <div className="-mx-2 px-2 py-2">{content}</div>
              )}
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

/* ─── CadenceCalendar ─── custom heatmap; no InstUI counterpart ──── */

export function CadenceCalendar({
  days,
  title = "Practice cadence",
  description = "Each square is a day. Darker = more practice.",
}: {
  days: CadenceDay[];
  title?: string;
  description?: string;
}) {
  if (days.length === 0) {
    return (
      <Section title={title} description={description}>
        <Text size="small" color="secondary">
          Run a few sessions and your cadence calendar appears here.
        </Text>
      </Section>
    );
  }
  const max = Math.max(1, ...days.map((d) => d.count));
  const totalDays = days.length;
  const cols = Math.ceil(totalDays / 7);
  const grid: Array<CadenceDay | null> = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < 7; r++) {
      const idx = c * 7 + r;
      grid[r * cols + c] = days[idx] ?? null;
    }
  }
  return (
    <Section title={title} description={description}>
      <Flex alignItems="end" gap="small">
        <Flex.Item shouldGrow shouldShrink>
          <div
            className="grid w-full gap-[3px]"
            style={{
              gridTemplateRows: "repeat(7, 12px)",
              gridAutoFlow: "column",
              gridAutoColumns: "minmax(0, 12px)",
            }}
          >
            {grid.map((d, i) => {
              if (!d) {
                return (
                  <div
                    key={i}
                    className="size-3 rounded-[2px] bg-transparent"
                    aria-hidden
                  />
                );
              }
              const intensity =
                d.count === 0 ? 0 : Math.min(4, Math.ceil((d.count / max) * 4));
              const bg =
                intensity === 0
                  ? "bg-[#E8EAEC]"
                  : intensity === 1
                    ? "bg-[#BFDDF3]"
                    : intensity === 2
                      ? "bg-[#7FBAE5]"
                      : intensity === 3
                        ? "bg-[#3F94D0]"
                        : "bg-[#0056D2]";
              return (
                <div
                  key={i}
                  className={cn("size-3 rounded-[2px]", bg)}
                  title={`${d.date}: ${d.count} session${d.count === 1 ? "" : "s"}`}
                />
              );
            })}
          </div>
        </Flex.Item>
        <Flex.Item>
          <Flex alignItems="center" gap="xx-small">
            <Flex.Item>
              <Text size="x-small" color="secondary">
                Less
              </Text>
            </Flex.Item>
            <Flex.Item>
              <span className="size-3 rounded-[2px] bg-[#E8EAEC]" />
            </Flex.Item>
            <Flex.Item>
              <span className="size-3 rounded-[2px] bg-[#BFDDF3]" />
            </Flex.Item>
            <Flex.Item>
              <span className="size-3 rounded-[2px] bg-[#7FBAE5]" />
            </Flex.Item>
            <Flex.Item>
              <span className="size-3 rounded-[2px] bg-[#3F94D0]" />
            </Flex.Item>
            <Flex.Item>
              <span className="size-3 rounded-[2px] bg-[#0056D2]" />
            </Flex.Item>
            <Flex.Item>
              <Text size="x-small" color="secondary">
                More
              </Text>
            </Flex.Item>
          </Flex>
        </Flex.Item>
      </Flex>
    </Section>
  );
}

/* ─── SignalList ─────────────────────────────────────────────────── */

export function SignalList({
  title,
  description,
  rows,
}: {
  title: string;
  description?: string;
  rows: Array<{
    label: string;
    value: string | number;
    hint?: string;
    tone?: "neutral" | "warn" | "good";
  }>;
}) {
  if (rows.length === 0) return null;
  return (
    <Section title={title} description={description} padded={false}>
      <ul className="divide-y divide-[#E8EAEC]">
        {rows.map((r) => {
          const valueColor =
            r.tone === "warn"
              ? "danger"
              : r.tone === "good"
                ? "success"
                : "primary";
          return (
            <li key={r.label}>
              <View as="div" padding="x-small medium">
                <Flex alignItems="center" justifyItems="space-between" gap="medium">
                  <Flex.Item shouldGrow shouldShrink>
                    <Text size="small" weight="weightImportant">
                      {r.label}
                    </Text>
                    {r.hint ? (
                      <Text size="small" color="secondary">
                        {" "}
                        {r.hint}
                      </Text>
                    ) : null}
                  </Flex.Item>
                  <Flex.Item>
                    <Text size="small" weight="weightImportant" color={valueColor}>
                      {r.value}
                    </Text>
                  </Flex.Item>
                </Flex>
              </View>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/* ─── ZoneHeader ─────────────────────────────────────────────────── */

export function ZoneHeader({ title, subtitle }: SectionHeader) {
  return (
    <View as="div" padding="x-small 0 0 0">
      <Heading variant="label" level="h2">
        {title}
      </Heading>
      {subtitle ? (
        <View as="div" margin="xxx-small 0 0 0">
          <Text size="small" color="secondary">
            {subtitle}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/* ─── OverviewEmptyState ─── InstUI Billboard ────────────────────── */

export function OverviewEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action: React.ReactNode;
}) {
  return (
    <View
      as="div"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="x-large"
      textAlign="center"
    >
      <Billboard
        size="medium"
        hero={() => (
          <Sparkles className="text-[#0056D2] size-12" aria-hidden />
        )}
        heading={title}
        message={description}
      />
      <View as="div" margin="medium 0 0 0">
        {action}
      </View>
    </View>
  );
}

/* ─── Primary / Secondary actions ─── real InstUI Buttons ────────── */

export function PrimaryAction({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Button color="primary" href={href}>
      {children}
    </Button>
  );
}

export function SecondaryAction({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Button color="secondary" href={href}>
      {children}
    </Button>
  );
}
