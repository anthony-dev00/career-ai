"use client";

import { ScoreHero, MomentumRow } from "@/components/results/gamification";
import type { MomentumStats } from "@/lib/insights/speech";
import type {
  CVAnalysisBundle,
  ExperienceAnalysis,
} from "@/types/cv";

import { FieldLabel } from "./atoms";

/**
 * Hand-rolled SVG hex radar. We dropped recharts' RadarChart for this view
 * because it intermittently rendered empty polygon paths under multi-series
 * configurations — and we don't need its full interactivity here.
 *
 * Six axes, fixed order (Punch / Voice / Quant / Read / Align / ATS), each
 * 0–100. Two layers: a dashed "target = 70" reference hexagon and a filled
 * polygon for the user.
 */
export function HexRadar({
  overall,
  experienceMetrics,
  atsCleanRatio,
}: {
  overall: CVAnalysisBundle["overall"] | undefined | null;
  experienceMetrics?: ExperienceAnalysis["metrics"] | null;
  atsCleanRatio: number;
}) {
  const punch = Math.round((overall?.impact_density ?? 0) * 100);
  const voice = Math.round((overall?.action_verb_diversity ?? 0) * 100);
  const quant = Math.round(
    (overall?.quantified_bullets_ratio ??
      experienceMetrics?.quantified_bullets_ratio ??
      0) * 100,
  );
  const read =
    overall?.readability_grade === null ||
    overall?.readability_grade === undefined
      ? 0
      : Math.max(0, Math.min(100, 100 - (overall.readability_grade - 5) * 9));
  const align = Math.round(overall?.role_alignment_score ?? 0);
  const ats = Math.round(atsCleanRatio * 100);

  const axes = [
    { label: "Punch", value: punch },
    { label: "Voice", value: voice },
    { label: "Quant", value: quant },
    { label: "Read", value: read },
    { label: "Align", value: align },
    { label: "ATS", value: ats },
  ];

  // Viewport
  const size = 320;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 110;
  const target = 70; // 70/100 strong-threshold reference ring

  // Returns (x, y) for a value on a given axis index (0..5), starting at
  // 12 o'clock and going clockwise.
  const point = (axisIdx: number, valuePct: number): [number, number] => {
    const angle = (Math.PI * 2 * axisIdx) / axes.length - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, valuePct)) / 100) * radius;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  };

  const polygonPath = (pcts: number[]): string =>
    pcts
      .map((v, i) => {
        const [x, y] = point(i, v);
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ") + " Z";

  const userPoints = axes.map((a) => a.value);
  const targetPoints = axes.map(() => target);

  // Grid rings at 25, 50, 75, 100
  const rings = [25, 50, 75, 100];

  return (
    <div className="w-full">
      <div className="flex justify-center">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          aria-label="CV attribute hex"
        >
          {/* Grid rings (light hexagons) */}
          {rings.map((r, ri) => (
            <polygon
              key={ri}
              points={axes
                .map((_, i) => {
                  const [x, y] = point(i, r);
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(" ")}
              fill="none"
              stroke="#E8EAEC"
              strokeWidth={1}
            />
          ))}

          {/* Axis spokes */}
          {axes.map((_, i) => {
            const [x, y] = point(i, 100);
            return (
              <line
                key={i}
                x1={cx}
                y1={cy}
                x2={x}
                y2={y}
                stroke="#E8EAEC"
                strokeWidth={1}
              />
            );
          })}

          {/* Target ring (dashed green) */}
          <path
            d={polygonPath(targetPoints)}
            fill="#0B7B3E"
            fillOpacity={0.06}
            stroke="#0B7B3E"
            strokeWidth={1.5}
            strokeDasharray="3 3"
          />

          {/* User polygon (filled blue) */}
          <path
            d={polygonPath(userPoints)}
            fill="#0056D2"
            fillOpacity={0.3}
            stroke="#0056D2"
            strokeWidth={3}
          />

          {/* User dots */}
          {axes.map((a, i) => {
            const [x, y] = point(i, a.value);
            return (
              <circle key={i} cx={x} cy={y} r={5} fill="#0056D2" />
            );
          })}

          {/* Axis labels (outside the ring) */}
          {axes.map((a, i) => {
            const [lx, ly] = point(i, 130);
            return (
              <text
                key={i}
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="14"
                fontWeight={700}
                fill="#2D3B45"
              >
                {a.label}
              </text>
            );
          })}
        </svg>
      </div>
      <div className="mt-1 flex items-center justify-center gap-5 text-[13px] uppercase tracking-[0.08em] text-[#6B7280]">
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block size-2.5 rounded-full bg-[#0056D2]"
            aria-hidden
          />
          You
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block size-2.5 rounded-full bg-[#0B7B3E]"
            aria-hidden
          />
          Target (70)
        </span>
      </div>
    </div>
  );
}

export function ScoutVerdictCard({
  score,
  emoji,
  verdict,
  helper,
  momentum,
  isPersonalBest,
  delta,
}: {
  score: number | null;
  emoji: string;
  verdict: string;
  helper: string;
  momentum: MomentumStats;
  isPersonalBest: boolean;
  delta: number | null;
}) {
  return (
    <div className="flex h-full flex-col justify-between gap-5 rounded-lg border border-[#E8EAEC] bg-white p-6">
      <div>
        <FieldLabel>Scout verdict</FieldLabel>
        <div className="mt-4">
          <ScoreHero
            score={score}
            emoji={emoji}
            reaction={verdict}
            helper={helper}
          />
        </div>
      </div>
      <div>
        <MomentumRow
          momentum={momentum}
          isPersonalBest={isPersonalBest}
          deltaVsAvg={delta}
        />
      </div>
    </div>
  );
}
