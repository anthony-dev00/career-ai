"use client";

import { Sparkles } from "lucide-react";
import { Flex, Heading, Pill, Text, View } from "@instructure/ui";

import { cn } from "@/lib/utils";
import type { Category } from "@/lib/insights/shared/categorize";

/**
 * Map our internal Category → InstUI Pill color so dots/badges respect the
 * Canvas theme. `none` falls back to neutral InstUI "primary".
 */
const CATEGORY_PILL: Record<Category, "success" | "warning" | "danger" | "primary"> = {
  strong: "success",
  watch: "warning",
  focus: "danger",
  none: "primary",
};

const CATEGORY_TEXT_COLOR: Record<Category, "success" | "warning" | "danger" | "secondary"> = {
  strong: "success",
  watch: "warning",
  focus: "danger",
  none: "secondary",
};

/**
 * Map Category → SVG stroke colour for the custom Speedometer/Sine drawings.
 * Pulled from Canvas tokens so the SVG matches the rest of the InstUI page.
 */
const CATEGORY_SVG_COLOR: Record<Category, string> = {
  strong: "#0B7B3E",
  watch: "#CF4A00",
  focus: "#C7000A",
  none: "#6B7280",
};

/**
 * CategoryDot — Pill-shaped status indicator. Real InstUI Pill instead of a
 * hand-rolled dot, because Pill is the team's canonical "status" component.
 */
export function CategoryDot({
  category,
  label,
}: {
  category: Category;
  label?: string;
  /** kept for API back-compat; ignored under InstUI */
  size?: "sm" | "md";
}) {
  return <Pill color={CATEGORY_PILL[category]}>{label ?? "—"}</Pill>;
}

/**
 * MetricSpeedometer — 180° arc with target band + needle.
 * SVG geometry stays (no InstUI equivalent); value/aim labels go through
 * Heading and Text so typography matches the Canvas theme.
 */
export function MetricSpeedometer({
  value,
  bandMin,
  bandMax,
  domainMin = 60,
  domainMax = 220,
  category,
  unit = "wpm",
}: {
  value: number | null;
  bandMin: number;
  bandMax: number;
  domainMin?: number;
  domainMax?: number;
  category: Category;
  unit?: string;
}) {
  const range = domainMax - domainMin;
  const clamp = (v: number) => Math.max(0, Math.min(1, (v - domainMin) / range));
  const valueFrac = value !== null ? clamp(value) : null;
  const minFrac = clamp(bandMin);
  const maxFrac = clamp(bandMax);

  const cx = 70;
  const cy = 70;
  const r = 60;
  const fracToAngle = (f: number) => Math.PI - f * Math.PI;
  const polar = (f: number) => {
    const a = fracToAngle(f);
    return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  };
  const [bandStartX, bandStartY] = polar(minFrac);
  const [bandEndX, bandEndY] = polar(maxFrac);
  const largeArc = maxFrac - minFrac > 0.5 ? 1 : 0;
  const bandPath = `M ${bandStartX} ${bandStartY} A ${r} ${r} 0 ${largeArc} 0 ${bandEndX} ${bandEndY}`;

  const needleAngle = valueFrac !== null ? fracToAngle(valueFrac) : null;
  const needleX = needleAngle !== null ? cx + (r - 6) * Math.cos(needleAngle) : null;
  const needleY = needleAngle !== null ? cy - (r - 6) * Math.sin(needleAngle) : null;

  const stroke = CATEGORY_SVG_COLOR[category];

  return (
    <Flex direction="column" alignItems="center" gap="xx-small">
      <Flex.Item>
        <svg viewBox="0 0 140 80" className="h-24 w-36" aria-hidden>
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 1 1 ${cx + r} ${cy}`}
            stroke="#E8EAEC"
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d={bandPath}
            stroke="#0B7B3E"
            strokeOpacity={0.3}
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
          />
          {needleX !== null && needleY !== null ? (
            <>
              <line
                x1={cx}
                y1={cy}
                x2={needleX}
                y2={needleY}
                stroke={stroke}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx={cx} cy={cy} r={4} fill={stroke} />
            </>
          ) : null}
        </svg>
      </Flex.Item>
      <Flex.Item>
        <View as="div" textAlign="center">
          <Flex direction="row" alignItems="end" justifyItems="center" gap="xx-small">
            <Flex.Item>
              <Heading variant="titleCardLarge" level="h4">
                {value !== null ? Math.round(value) : "—"}
              </Heading>
            </Flex.Item>
            <Flex.Item>
              <Text size="small" color="secondary">
                {unit}
              </Text>
            </Flex.Item>
          </Flex>
          <View as="div" margin="xxx-small 0 0 0">
            <Text size="x-small" color="secondary">
              aim {bandMin}–{bandMax}
            </Text>
          </View>
        </View>
      </Flex.Item>
    </Flex>
  );
}

/**
 * MetricCounter — big number inside a category-tinted circle + target line.
 * Background tint stays custom (InstUI has no "category background" prop),
 * but typography routes through Heading + Text.
 */
const CATEGORY_BG: Record<Category, string> = {
  strong: "#E4F2E8",
  watch: "#FFEDDA",
  focus: "#FCE4E5",
  none: "#EDEEF0",
};

export function MetricCounter({
  value,
  target,
  category,
  unit,
  comparator = "≤",
}: {
  value: number | null;
  target: number;
  category: Category;
  unit: string;
  comparator?: "≤" | "≥";
}) {
  return (
    <Flex direction="column" alignItems="center" gap="x-small">
      <Flex.Item>
        <div
          className="flex size-20 items-center justify-center rounded-full"
          style={{ backgroundColor: CATEGORY_BG[category] }}
        >
          <Heading
            variant="titlePageMobile"
            level="h4"
            color={CATEGORY_TEXT_COLOR[category] as "primary"}
          >
            {value !== null ? value : "—"}
          </Heading>
        </div>
      </Flex.Item>
      <Flex.Item>
        <View as="div" textAlign="center">
          <Text size="small" weight="weightImportant">
            {unit}
          </Text>
          <View as="div" margin="xxx-small 0 0 0">
            <Text size="x-small" color="secondary">
              aim {comparator} {target}
            </Text>
          </View>
        </View>
      </Flex.Item>
    </Flex>
  );
}

/**
 * NextStepCard — single hero "Try this next" CTA. Uses InstUI View + Heading +
 * Text + Button so the surface matches the rest of the page; severity drives a
 * subtle border accent through View's borderColor.
 */
const SEVERITY_BORDER: Record<"high" | "medium" | "low", "danger" | "info" | "primary"> = {
  high: "danger",
  medium: "info",
  low: "primary",
};

export function NextStepCard({
  title,
  detail,
  severity,
  onAction,
  actionLabel,
}: {
  title: string;
  detail: string;
  severity: "high" | "medium" | "low";
  onAction?: () => void;
  actionLabel?: string;
}) {
  return (
    <View
      as="section"
      background="primary"
      borderWidth="medium"
      borderColor={SEVERITY_BORDER[severity]}
      borderRadius="medium"
      padding="medium"
    >
      <Flex alignItems="start" gap="small">
        <Flex.Item>
          <Sparkles className="size-5 text-[#CF4A00]" aria-hidden />
        </Flex.Item>
        <Flex.Item shouldShrink shouldGrow>
          <Text
            size="x-small"
            weight="weightImportant"
            color="secondary"
            transform="uppercase"
          >
            Try this next time
          </Text>
          <View as="div" margin="xxx-small 0 0 0">
            <Heading variant="titleCardSection" level="h3">
              {title}
            </Heading>
          </View>
          <View as="div" margin="small 0 0 0">
            <Text>{detail}</Text>
          </View>
          {onAction && actionLabel ? (
            <View as="div" margin="small 0 0 0">
              {/* Plain button kept so callers can pass any onClick handler;
                  swap to InstUI Button if a navigation-only variant is needed. */}
              <button
                type="button"
                onClick={onAction}
                className="inline-flex items-center justify-center rounded-md bg-[#0056D2] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#003E94]"
              >
                {actionLabel}
              </button>
            </View>
          ) : null}
        </Flex.Item>
      </Flex>
    </View>
  );
}

/**
 * MetricCard — wrapper for each Pace/Fillers/Voice/Pauses tile in the Speech
 * results page. Header with label + category Pill; centred visual; optional
 * advice sentence below.
 */
export function MetricCard({
  label,
  category,
  statusLabel,
  advice,
  children,
}: {
  label: string;
  category: Category;
  statusLabel: string;
  advice?: string | null;
  children: React.ReactNode;
}) {
  return (
    <View
      as="div"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="medium"
    >
      <Flex direction="column" gap="small">
        <Flex.Item>
          <Flex justifyItems="space-between" alignItems="start" gap="small">
            <Flex.Item shouldShrink>
              <Text
                size="x-small"
                weight="weightImportant"
                color="secondary"
                transform="uppercase"
              >
                {label}
              </Text>
            </Flex.Item>
            <Flex.Item>
              <CategoryDot category={category} label={statusLabel} />
            </Flex.Item>
          </Flex>
        </Flex.Item>
        <Flex.Item>
          <div className={cn("flex items-center justify-center")}>{children}</div>
        </Flex.Item>
        {advice ? (
          <Flex.Item>
            <Text size="small">{advice}</Text>
          </Flex.Item>
        ) : null}
      </Flex>
    </View>
  );
}
