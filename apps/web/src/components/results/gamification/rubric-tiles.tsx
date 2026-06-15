"use client";

import { useState } from "react";
import {
  Flex,
  Heading,
  Pill,
  Text,
  View,
} from "@instructure/ui";
import { Mic, Smile, Meh, Frown } from "lucide-react";
import {
  CategoryBar,
  DonutChart,
  SparkAreaChart,
} from "@tremor/react";
import GaugeComponent from "react-gauge-component";

import { cn } from "@/lib/utils";
import type { Category } from "@/lib/insights/shared/categorize";

/* ─── ShowMore — truncates long text with toggle ───────────────────── */

export function ShowMore({
  text,
  charLimit = 140,
  size = "medium",
}: {
  text: string;
  charLimit?: number;
  size?: "medium" | "large";
}) {
  const [expanded, setExpanded] = useState(false);
  if (!text) return null;
  const needs = text.length > charLimit + 20;
  const shown = expanded || !needs ? text : `${text.slice(0, charLimit).trim()}…`;
  return (
    <div>
      <Text size={size}>{shown}</Text>
      {needs ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="ml-1 text-[14px] font-semibold text-[#0056D2] hover:underline focus-visible:outline-none focus-visible:underline"
        >
          {expanded ? "Show less" : "Read more"}
        </button>
      ) : null}
    </div>
  );
}

/* ─── pickRubricViz — name → viz key (lenient match) ───────────────── */

export type RubricVizKey =
  | "pace"
  | "pauses"
  | "loudness"
  | "pitch"
  | "confidence"
  | "clarity"
  | "structure"
  | "impact"
  | "environment"
  | "default";

export function pickRubricViz(name: string): RubricVizKey {
  const n = name.toLowerCase();
  if (n.includes("pace") || n.includes("speed")) return "pace";
  if (n.includes("pause") || n.includes("hesit")) return "pauses";
  if (n.includes("loud") || n.includes("volume")) return "loudness";
  if (n.includes("vari") || n.includes("pitch") || n.includes("tone")) return "pitch";
  if (n.includes("confidence")) return "confidence";
  if (n.includes("clarity") || n.includes("clear")) return "clarity";
  if (n.includes("structure") || n.includes("flow")) return "structure";
  if (n.includes("impact") || n.includes("emphasis")) return "impact";
  if (n.includes("environment") || n.includes("mic") || n.includes("noise"))
    return "environment";
  return "default";
}

/* ─── Category palettes (Canvas tone tokens) ───────────────────────── */

const CAT_TONE: Record<Category, { stroke: string; fill: string; soft: string; text: string }> = {
  strong: { stroke: "#0B7B3E", fill: "#C7E9D2", soft: "#E4F2E8", text: "text-[#0B7B3E]" },
  watch: { stroke: "#CF4A00", fill: "#F8D9BB", soft: "#FFEDDA", text: "text-[#CF4A00]" },
  focus: { stroke: "#C7000A", fill: "#F4C4C7", soft: "#FCE4E5", text: "text-[#C7000A]" },
  none: { stroke: "#6B7280", fill: "#D5D9DD", soft: "#EDEEF0", text: "text-[#6B7280]" },
};

/* ─── RubricTile — wrapper ─────────────────────────────────────────── */

export function RubricTile({
  name,
  score,
  category,
  rationale,
  visual,
}: {
  name: string;
  score: number;
  category: Category;
  rationale: string;
  visual: React.ReactNode;
}) {
  return (
    <View
      as="article"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="medium"
    >
      <Flex direction="column" gap="small">
        <Flex.Item>
          <Flex justifyItems="space-between" alignItems="center" gap="small">
            <Flex.Item shouldShrink shouldGrow>
              <Heading variant="titleCardRegular" level="h4">
                {name}
              </Heading>
            </Flex.Item>
            <Flex.Item>
              <Pill
                color={
                  category === "strong"
                    ? "success"
                    : category === "watch"
                      ? "warning"
                      : category === "focus"
                        ? "danger"
                        : "primary"
                }
              >
                {score}/100
              </Pill>
            </Flex.Item>
          </Flex>
        </Flex.Item>
        <Flex.Item>
          <div className="flex items-center justify-center py-2">{visual}</div>
        </Flex.Item>
        {rationale ? (
          <Flex.Item>
            <ShowMore text={rationale} size="large" />
          </Flex.Item>
        ) : null}
      </Flex>
    </View>
  );
}

/* ─── Visual 1: Speedometer (Pace) — react-gauge-component ─────────── */

export function SpeedometerViz({
  value,
  category,
  domainMin = 60,
  domainMax = 220,
  bandMin = 120,
  bandMax = 165,
  unit = "wpm",
}: {
  value: number | null;
  category: Category;
  domainMin?: number;
  domainMax?: number;
  bandMin?: number;
  bandMax?: number;
  unit?: string;
}) {
  const tone = CAT_TONE[category];
  // Three sub-arcs: slow zone | target zone (green) | fast zone.
  const subArcs = [
    { limit: bandMin, color: "#F4C4C7" },
    { limit: bandMax, color: "#C7E9D2" },
    { limit: domainMax, color: "#F8D9BB" },
  ];
  return (
    <div className="w-44">
      <GaugeComponent
        type="semicircle"
        minValue={domainMin}
        maxValue={domainMax}
        value={value ?? domainMin}
        arc={{
          width: 0.22,
          padding: 0.01,
          cornerRadius: 4,
          subArcs,
        }}
        pointer={{
          type: "needle",
          color: tone.stroke,
          length: 0.78,
          width: 14,
          elastic: false,
        }}
        labels={{
          valueLabel: {
            formatTextValue: (v) => `${Math.round(Number(v))} ${unit}`,
            style: {
              fill: "#2D3B45",
              fontSize: "26px",
              fontWeight: 600,
              textShadow: "none",
            },
          },
          tickLabels: {
            type: "outer",
            ticks: [{ value: bandMin }, { value: bandMax }],
            defaultTickValueConfig: {
              style: { fill: "#6B7280", fontSize: "9px" },
            },
          },
        }}
        style={{ width: "100%", height: 110 }}
      />
    </div>
  );
}

/* ─── Visual 2: Pause Distribution (vertical "bubble" plot) ────────── */

export function PausesViz({
  pauses,
  totalDuration,
  category,
}: {
  pauses: Array<{ at: number; duration: number }>;
  totalDuration: number;
  category: Category;
}) {
  const tone = CAT_TONE[category];
  if (pauses.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1.5">
        <div className="flex h-20 w-44 items-center justify-center rounded-md bg-[#E4F2E8]">
          <span className="text-[14px] font-semibold text-[#0B7B3E]">
            No long pauses
          </span>
        </div>
        <span className="text-[11px] text-[#6B7280]">Smooth flow</span>
      </div>
    );
  }
  const maxDuration = Math.max(...pauses.map((p) => p.duration));
  return (
    <div className="w-full">
      <div className="relative h-16 w-full rounded-md bg-[#F1F3F5] px-3">
        {/* Track */}
        <div className="absolute inset-x-3 top-1/2 h-px bg-[#C7CDD1]" />
        {/* Pause bubbles */}
        {pauses.map((p, i) => {
          const leftPct = totalDuration > 0 ? Math.max(0, Math.min(100, (p.at / totalDuration) * 100)) : 0;
          const size = Math.max(8, (p.duration / maxDuration) * 26);
          return (
            <div
              key={i}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white"
              style={{
                left: `${leftPct}%`,
                width: `${size}px`,
                height: `${size}px`,
                backgroundColor: tone.stroke,
                opacity: 0.85,
              }}
              title={`${p.duration.toFixed(1)}s at ${formatTs(p.at)}`}
            />
          );
        })}
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#6B7280]">
        <span>{pauses.length} pause{pauses.length === 1 ? "" : "s"}</span>
        <span>{pauses.reduce((s, p) => s + p.duration, 0).toFixed(1)}s total</span>
      </div>
    </div>
  );
}

/* ─── Visual 3: Loudness mini sparkline — Tremor SparkAreaChart ───── */

const CAT_TREMOR_COLOR: Record<Category, "emerald" | "amber" | "rose" | "gray"> = {
  strong: "emerald",
  watch: "amber",
  focus: "rose",
  none: "gray",
};

export function LoudnessTileViz({
  series,
  category,
}: {
  series: number[];
  category: Category;
}) {
  if (series.length === 0) {
    return (
      <div className="flex h-20 w-44 items-center justify-center rounded-md bg-[#F1F3F5]">
        <Text size="small" color="secondary">
          No volume data
        </Text>
      </div>
    );
  }
  // Tremor wants `data` = [{x, value}]. Use index as x.
  const data = series.map((v, i) => ({ t: i, rms: v }));
  return (
    <div className="w-44">
      <SparkAreaChart
        data={data}
        index="t"
        categories={["rms"]}
        colors={[CAT_TREMOR_COLOR[category]]}
        className="h-20 w-full"
        curveType="monotone"
      />
    </div>
  );
}

/* ─── Visual 4: Pitch sine wave ────────────────────────────────────── */

export function PitchViz({
  pitchRange,
  category,
}: {
  pitchRange: number | null;
  category: Category;
}) {
  // Amplitude scales with pitch range (semitones). 0 = monotone, 14 = highly varied.
  const amplitude =
    pitchRange === null
      ? 4
      : Math.max(1.5, Math.min(20, pitchRange * 1.3));
  const tone = CAT_TONE[category];
  const samples = 60;
  const points: string[] = [];
  for (let i = 0; i <= samples; i++) {
    const x = (i / samples) * 160;
    const y = 35 - Math.sin((i / samples) * Math.PI * 4) * amplitude;
    points.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return (
    <svg viewBox="0 0 160 70" className="h-20 w-44" aria-hidden>
      <path d={points.join(" ")} stroke={tone.stroke} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <text x={80} y={62} textAnchor="middle" className="fill-[#6B7280] text-[10px]">
        {pitchRange !== null ? `${pitchRange.toFixed(1)} semitones` : "—"}
      </text>
    </svg>
  );
}

/* ─── Visual 5: Confidence gauge — react-gauge-component + face ────── */

export function ConfidenceViz({
  score,
  category,
}: {
  score: number;
  category: Category;
}) {
  const tone = CAT_TONE[category];
  const Face = score >= 70 ? Smile : score >= 45 ? Meh : Frown;
  const faceColor = score >= 70 ? "#0B7B3E" : score >= 45 ? "#CF4A00" : "#C7000A";
  return (
    <div className="relative inline-block h-28 w-44">
      <GaugeComponent
        type="semicircle"
        minValue={0}
        maxValue={100}
        value={Math.max(0, Math.min(100, score))}
        arc={{
          width: 0.25,
          padding: 0,
          cornerRadius: 6,
          subArcs: [
            { limit: 45, color: "#F4C4C7" },
            { limit: 70, color: "#F8D9BB" },
            { limit: 100, color: "#C7E9D2" },
          ],
        }}
        pointer={{
          type: "blob",
          color: tone.stroke,
          animationDelay: 0,
        }}
        labels={{ valueLabel: { hide: true }, tickLabels: { hideMinMax: true } }}
        style={{ width: "100%", height: 110 }}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-1 flex flex-col items-center">
        <Face className="size-6" style={{ color: faceColor }} aria-hidden />
        <span className="text-[12px] font-semibold tabular-nums text-[#2D3B45]">
          {score}/100
        </span>
      </div>
    </div>
  );
}

/* ─── Visual 6: Clarity 5-pip ladder ───────────────────────────────── */

export function ClarityViz({
  score,
  category,
}: {
  score: number;
  category: Category;
}) {
  const filled = Math.round((score / 100) * 5);
  const tone = CAT_TONE[category];
  return (
    <div className="flex items-end gap-2">
      {Array.from({ length: 5 }).map((_, i) => {
        const isFilled = i < filled;
        const height = 16 + i * 6;
        return (
          <div
            key={i}
            className="rounded-sm transition-colors"
            style={{
              width: 14,
              height,
              backgroundColor: isFilled ? tone.stroke : "#E8EAEC",
            }}
          />
        );
      })}
    </div>
  );
}

/* ─── Visual 7: Structure timeline — Tremor CategoryBar + transitions ── */

export function StructureViz({
  openingPct = 0.2,
  bodyPct = 0.65,
  endingPct = 0.15,
  transitions = [],
  category,
  duration,
}: {
  openingPct?: number;
  bodyPct?: number;
  endingPct?: number;
  transitions?: Array<{ at: number; note?: string }>;
  category: Category;
  duration: number;
}) {
  const tremorColor = CAT_TREMOR_COLOR[category];
  // CategoryBar uses percentages out of 100. Open/Body/End read as bands.
  const values = [
    Math.round(openingPct * 100),
    Math.round(bodyPct * 100),
    Math.round(endingPct * 100),
  ];
  return (
    <div className="w-full">
      <CategoryBar
        values={values}
        colors={[tremorColor, tremorColor, tremorColor]}
        showLabels={false}
        className="w-full"
      />
      <div className="mt-1 flex justify-between text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">
        <span>Open</span>
        <span>Body</span>
        <span>End</span>
      </div>
      {transitions.length > 0 && duration > 0 ? (
        <div className="relative mt-1 h-3">
          {transitions.map((t, i) => {
            const leftPct = Math.max(0, Math.min(100, (t.at / duration) * 100));
            return (
              <div
                key={i}
                className="absolute top-0 size-2 -translate-x-1/2 rounded-full bg-[#0056D2] ring-2 ring-white"
                style={{ left: `${leftPct}%` }}
                title={t.note ?? `Transition @ ${formatTs(t.at)}`}
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/* ─── Visual 8: Impact ring — Tremor DonutChart ───────────────────── */

export function ImpactViz({
  score,
  category,
}: {
  score: number;
  category: Category;
}) {
  const v = Math.max(0, Math.min(100, score));
  const data = [
    { name: "score", value: v },
    { name: "rest", value: 100 - v },
  ];
  const tremorColor = CAT_TREMOR_COLOR[category];
  return (
    <div className="relative size-24">
      <DonutChart
        data={data}
        category="value"
        index="name"
        colors={[tremorColor, "gray"]}
        showLabel={false}
        showAnimation
        className="h-24 w-24"
      />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="text-[18px] font-semibold tabular-nums text-[#2D3B45]">
          {score}
        </span>
      </div>
    </div>
  );
}

/* ─── Visual 9: Environment (mic + clipping bar) ──────────────────── */

export function EnvironmentViz({
  clippingRatio,
  category,
}: {
  clippingRatio: number | null;
  category: Category;
}) {
  // 0 = clean, 0.05 = mild clip, 0.2+ = bad
  const pct = clippingRatio !== null ? Math.min(1, clippingRatio * 20) : 0;
  const tone = CAT_TONE[category];
  return (
    <div className="flex flex-col items-center gap-2">
      <Mic
        className={cn("size-9", tone.text)}
        aria-hidden
      />
      <div className="relative h-2 w-40 overflow-hidden rounded-full bg-[#E8EAEC]">
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${pct * 100}%`, backgroundColor: tone.stroke }}
        />
      </div>
      <span className="text-[11px] text-[#6B7280]">
        {clippingRatio !== null ? `${(clippingRatio * 100).toFixed(1)}% clipping` : "Mic quality"}
      </span>
    </div>
  );
}

/* ─── Default fallback: horizontal bar ────────────────────────────── */

export function DefaultBarViz({
  score,
  category,
}: {
  score: number;
  category: Category;
}) {
  const tone = CAT_TONE[category];
  return (
    <div className="w-44">
      <div className="relative h-3 w-full overflow-hidden rounded-full bg-[#E8EAEC]">
        <div
          className="h-full rounded-full transition-[width] duration-700"
          style={{ width: `${Math.max(0, Math.min(100, score))}%`, backgroundColor: tone.stroke }}
        />
      </div>
    </div>
  );
}

function formatTs(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
