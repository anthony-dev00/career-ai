import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  type ModuleKey,
  getModuleOverviewPolicy,
} from "@/lib/dashboard/module-overview-policy";

export interface RoundScoreMeterProps {
  module: ModuleKey;
  value: number;
  title: string;
  subtitle?: string;
  minLabel?: string;
  maxLabel?: string;
  ctaHref?: string;
  ctaLabel?: string;
}

const SEGMENT_COLORS = ["#e8252a", "#ef6b6b", "#eab308", "#4ad078", "#16a34a"];

const MODULE_SCORE_COLOR: Record<ModuleKey, string> = {
  cv: "#335dd3",
  speech: "#0f766e",
  interview: "#1d4ed8",
  simulation: "#15803d",
};

export function RoundScoreMeter({
  module,
  value,
  title,
  subtitle,
  minLabel = "Lowest",
  maxLabel = "Highest",
  ctaHref,
  ctaLabel,
}: RoundScoreMeterProps) {
  const policy = getModuleOverviewPolicy(module);
  const score = clampScore(value);

  const centerX = 160;
  const centerY = 150;
  const outerRadius = 120;
  const innerRadius = 90;

  const needleAngle = 180 - (score / 100) * 180;
  const needleTip = polarToCartesian(centerX, centerY, 72, needleAngle);
  const needleLeft = polarToCartesian(needleTip.x, needleTip.y, 7, needleAngle + 148);
  const needleRight = polarToCartesian(needleTip.x, needleTip.y, 7, needleAngle - 148);

  const actionHref = ctaHref ?? policy.ctaHref;
  const actionLabel = ctaLabel ?? policy.ctaLabel;

  return (
    <div className="rounded-[16px] border border-white/60 bg-white/80 p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          {subtitle ? <p className="text-sm text-slate-600">{subtitle}</p> : null}
        </div>
        {actionHref && actionLabel ? (
          <Button
            asChild
            variant="outline"
            size="sm"
            className="rounded-lg border-[#c9cff8] bg-[#e4e7fb] text-slate-900"
          >
            <Link href={actionHref}>{actionLabel}</Link>
          </Button>
        ) : null}
      </div>

      <div className="mt-5">
        <div className="relative w-full max-w-[380px]">
          <svg viewBox="0 0 320 200" className="w-full">
            {SEGMENT_COLORS.map((color, index) => {
              const startAngle = 180 - index * 36 + 2;
              const endAngle = 180 - (index + 1) * 36 - 2;

              return (
                <path
                  key={color}
                  d={describeRingSegment(
                    centerX,
                    centerY,
                    outerRadius,
                    innerRadius,
                    startAngle,
                    endAngle,
                  )}
                  fill={color}
                />
              );
            })}

            <text
              x={centerX}
              y={86}
              textAnchor="middle"
              fontSize="28"
              fontWeight="700"
              fill={MODULE_SCORE_COLOR[module]}
            >
              {score}
            </text>
            <text x={centerX} y={108} textAnchor="middle" fontSize="14" fill="#64748b">
              Score
            </text>

            <line
              x1={centerX}
              y1={centerY}
              x2={needleTip.x}
              y2={needleTip.y}
              stroke="#3b4a5f"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <polygon
              points={`${needleTip.x},${needleTip.y} ${needleLeft.x},${needleLeft.y} ${needleRight.x},${needleRight.y}`}
              fill="#3b4a5f"
            />
            <circle cx={centerX} cy={centerY} r="16" fill="white" stroke="#3b4a5f" strokeWidth="4" />
            <circle cx={centerX} cy={centerY} r="7" fill="#3b4a5f" />
          </svg>

          <div className="absolute bottom-1 left-0 text-xs text-slate-500">{minLabel}</div>
          <div className="absolute bottom-1 right-0 text-xs text-slate-500">{maxLabel}</div>
        </div>
      </div>
    </div>
  );
}

function clampScore(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleInDegrees: number,
) {
  const angleInRadians = (angleInDegrees * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(angleInRadians),
    y: cy - radius * Math.sin(angleInRadians),
  };
}

function describeRingSegment(
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  startAngle: number,
  endAngle: number,
) {
  const outerStart = polarToCartesian(cx, cy, outerRadius, startAngle);
  const outerEnd = polarToCartesian(cx, cy, outerRadius, endAngle);
  const innerStart = polarToCartesian(cx, cy, innerRadius, startAngle);
  const innerEnd = polarToCartesian(cx, cy, innerRadius, endAngle);

  const largeArcFlag = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;

  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArcFlag} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArcFlag} 0 ${innerStart.x} ${innerStart.y}`,
    "Z",
  ].join(" ");
}
