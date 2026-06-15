"use client";

import { useEffect, useState } from "react";
import { Flame, Sparkles, Star } from "lucide-react";
import { Flex, Heading, Pill, Text, View } from "@instructure/ui";

import { cn } from "@/lib/utils";
import type { MomentumStats } from "@/lib/insights/speech";
import type { Category } from "@/lib/insights/shared/categorize";

/* ─── Animated count-up hook ─────────────────────────────────────── */

function useCountUp(target: number | null, durationMs = 850) {
  const [value, setValue] = useState<number | null>(target === null ? null : 0);
  useEffect(() => {
    if (target === null) return setValue(null);
    let raf = 0;
    const start = performance.now();
    const initial = 0;
    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      // ease-out cubic for a friendly settle
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(initial + (target - initial) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return value;
}

/* ─── ScoreHero ──────────────────────────────────────────────────── */

export function ScoreHero({
  score,
  outOf = 100,
  emoji,
  reaction,
  helper,
}: {
  score: number | null;
  outOf?: number;
  emoji?: string;
  reaction: string;
  helper?: string;
}) {
  const animated = useCountUp(score);
  return (
    <View
      as="section"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="x-large"
      textAlign="center"
    >
      <Flex direction="column" alignItems="center" gap="medium">
        <Flex.Item>
          <Flex alignItems="end" gap="small">
            <Flex.Item>
              <span
                className="text-[88px] font-semibold leading-none tracking-tight tabular-nums text-[#2D3B45]"
                aria-label={`Score ${score ?? 0} out of ${outOf}`}
              >
                {animated ?? "—"}
              </span>
            </Flex.Item>
            <Flex.Item>
              <View as="div" margin="0 0 small 0">
                <Text size="x-large" color="secondary">
                  /{outOf}
                </Text>
              </View>
            </Flex.Item>
            {emoji ? (
              <Flex.Item>
                <View as="div" margin="0 0 small 0">
                  <span className="text-[44px]" aria-hidden>
                    {emoji}
                  </span>
                </View>
              </Flex.Item>
            ) : null}
          </Flex>
        </Flex.Item>
        <Flex.Item>
          <Heading variant="titleSection" level="h1">
            {reaction}
          </Heading>
        </Flex.Item>
        {helper ? (
          <Flex.Item>
            <Text size="medium" color="secondary">
              {helper}
            </Text>
          </Flex.Item>
        ) : null}
      </Flex>
    </View>
  );
}

/* ─── Momentum badges (streak, personal best, etc.) ──────────────── */

export function MomentumRow({
  momentum,
  isPersonalBest,
  deltaVsAvg,
}: {
  momentum: MomentumStats;
  isPersonalBest: boolean;
  deltaVsAvg: number | null;
}) {
  const badges: Array<{
    icon: React.ReactNode;
    label: string;
    tone: "good" | "info" | "neutral";
  }> = [];
  if (isPersonalBest) {
    badges.push({
      icon: <Star className="size-3.5" aria-hidden />,
      label: "New personal best",
      tone: "good",
    });
  }
  if (momentum.streakDays >= 2) {
    badges.push({
      icon: <Flame className="size-3.5" aria-hidden />,
      label: `${momentum.streakDays}-day streak`,
      tone: "info",
    });
  }
  if (momentum.runsThisWeek >= 3) {
    badges.push({
      icon: <Sparkles className="size-3.5" aria-hidden />,
      label: `${momentum.runsThisWeek} takes this week`,
      tone: "info",
    });
  }
  if (
    deltaVsAvg !== null &&
    deltaVsAvg >= 5 &&
    !isPersonalBest
  ) {
    badges.push({
      icon: <Sparkles className="size-3.5" aria-hidden />,
      label: `+${deltaVsAvg} vs your average`,
      tone: "good",
    });
  }
  if (badges.length === 0) return null;
  return (
    <Flex gap="x-small" justifyItems="center" wrap="wrap">
      {badges.map((b, i) => {
        const cls =
          b.tone === "good"
            ? "border-[#A8DFB4] bg-[#E4F2E8] text-[#0B7B3E]"
            : b.tone === "info"
              ? "border-[#9CC5E6] bg-[#EDF5FC] text-[#0056D2]"
              : "border-[#C7CDD1] bg-white text-[#2D3B45]";
        return (
          <Flex.Item key={i}>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-semibold",
                cls,
              )}
            >
              {b.icon}
              {b.label}
            </span>
          </Flex.Item>
        );
      })}
    </Flex>
  );
}

/* ─── StatChip — compact 4-up tile ───────────────────────────────── */

const CATEGORY_TONE: Record<Category, { meter: string; text: string }> = {
  strong: { meter: "bg-[#0B7B3E]", text: "text-[#0B7B3E]" },
  watch: { meter: "bg-[#CF4A00]", text: "text-[#CF4A00]" },
  focus: { meter: "bg-[#C7000A]", text: "text-[#C7000A]" },
  none: { meter: "bg-[#C7CDD1]", text: "text-[#6B7280]" },
};

export function StatChip({
  label,
  value,
  unit,
  category,
  statusWord,
  meterPct,
  meterTargetPct,
}: {
  label: string;
  value: number | string;
  unit?: string;
  category: Category;
  statusWord: string;
  /** 0–100. Where the user landed. */
  meterPct: number;
  /** 0–100. Where the target zone starts (optional). */
  meterTargetPct?: number;
}) {
  const tone = CATEGORY_TONE[category];
  return (
    <View
      as="div"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="medium"
    >
      <Flex direction="column" gap="x-small">
        <Flex.Item>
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
          <Flex alignItems="end" gap="xx-small">
            <Flex.Item>
              <span className="text-[32px] font-semibold leading-none tracking-tight tabular-nums text-[#2D3B45]">
                {value}
              </span>
            </Flex.Item>
            {unit ? (
              <Flex.Item>
                <Text size="small" color="secondary">
                  {unit}
                </Text>
              </Flex.Item>
            ) : null}
          </Flex>
        </Flex.Item>
        <Flex.Item>
          <MiniMeter
            valuePct={meterPct}
            targetPct={meterTargetPct}
            barClassName={tone.meter}
          />
        </Flex.Item>
        <Flex.Item>
          <Text size="small" weight="weightImportant" color={categoryToInstUIColor(category)}>
            {statusWord}
          </Text>
        </Flex.Item>
      </Flex>
    </View>
  );
}

function categoryToInstUIColor(c: Category): "success" | "warning" | "danger" | "secondary" {
  switch (c) {
    case "strong":
      return "success";
    case "watch":
      return "warning";
    case "focus":
      return "danger";
    default:
      return "secondary";
  }
}

/* ─── MiniMeter — thin progress bar with optional target tick ───── */

export function MiniMeter({
  valuePct,
  targetPct,
  barClassName,
}: {
  valuePct: number;
  targetPct?: number;
  barClassName: string;
}) {
  const v = Math.max(0, Math.min(100, valuePct));
  return (
    <div className="relative h-1.5 w-full overflow-visible rounded-full bg-[#E8EAEC]">
      <div
        className={cn("h-full rounded-full transition-[width] duration-500", barClassName)}
        style={{ width: `${v}%` }}
      />
      {typeof targetPct === "number" ? (
        <div
          className="pointer-events-none absolute top-[-2px] h-[10px] w-[2px] rounded-sm bg-[#2D3B45]"
          style={{ left: `${Math.max(0, Math.min(100, targetPct))}%` }}
          aria-hidden
        />
      ) : null}
    </div>
  );
}

/* ─── PaceConsistencyChip — small inline indicator for advanced view ─ */

export function ConsistencyDot({
  consistency,
}: {
  consistency: "steady" | "choppy" | "unknown";
}) {
  const color =
    consistency === "steady"
      ? "success"
      : consistency === "choppy"
        ? "warning"
        : "primary";
  const label =
    consistency === "steady"
      ? "Steady"
      : consistency === "choppy"
        ? "Choppy"
        : "—";
  return <Pill color={color}>{label}</Pill>;
}
