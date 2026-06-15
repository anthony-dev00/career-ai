"use client";

import Image from "next/image";
import Link from "next/link";

import type { DailyGoalInfo } from "@/lib/dashboard/new-dashboard-types";

interface DailyGoalCardProps {
  goal: DailyGoalInfo;
}

const SEGMENT_COLORS = ["#e8252a", "#ef6b6b", "#eab308", "#4ad078", "#16a34a"];

function polarToCartesian(cx: number, cy: number, radius: number, angleInDegrees: number) {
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

export function DailyGoalCard({ goal }: DailyGoalCardProps) {
  const centerX = 137;
  const centerY = 134;
  const outerRadius = 114;
  const innerRadius = 97;
  const score = Number.isFinite(goal.pct) ? Math.max(0, Math.min(100, goal.pct)) : 0;

  // Needle position — points upward from center base
  const needleAngle = 180 - (score / 100) * 180;
  const needleTip = polarToCartesian(centerX, centerY, 90, needleAngle);

  const completed = goal.pct >= 100;

  return (
    <div
      className="overflow-hidden rounded-[10px] border-[1.5px] border-(--marketing-blue-200) shadow-[0px_4px_40px_0px_rgba(78,113,232,0.15)]"
      style={{
        backgroundImage:
          "linear-gradient(172deg, var(--dashboard-card-bg) 41.6%, var(--dashboard-card-bg-pale) 96.8%)",
      }}
    >
      {/* Heading */}
      <div
        className="border-b border-(--marketing-border) p-4"
        style={{
          backgroundImage:
            "linear-gradient(178deg, var(--dashboard-card-bg) 41.6%, var(--dashboard-card-bg-pale) 96.8%)",
        }}
      >
        <div className="flex items-center gap-2">
          <div className="size-10 shrink-0">
            <Image
              src="/icons/vuesax/target-icon.svg"
              alt=""
              className="size-full"
            width={20} height={20} />
          </div>
          <h3 className="text-[20px] font-bold leading-7 tracking-[-0.4px] text-(--dashboard-heading)">
            Daily Goal
          </h3>
        </div>
      </div>

      {/* Content — Gauge meter with amber gradient background */}
      <div
        className="relative"
        style={{
          backgroundImage:
            "linear-gradient(155deg, var(--marketing-cream) 44.7%, var(--marketing-gold-soft) 160%)",
        }}
      >
        {/* Sparkle decorations */}
        <Image
          src="/icons/vuesax/sparkle-btn-white.svg"
          alt=""
          className="absolute right-25 top-2 size-3 opacity-40"
        width={12} height={12} />
        <Image
          src="/icons/vuesax/sparkle-btn-white.svg"
          alt=""
          className="absolute left-13.5 top-27.5 size-3 opacity-40"
        width={12} height={12} />
        <Image
          src="/icons/vuesax/sparkle-btn-white.svg"
          alt=""
          className="absolute right-5 top-29.25 size-3 opacity-40"
        width={12} height={12} />
        <Image
          src="/icons/vuesax/sparkle-btn-white.svg"
          alt=""
          className="absolute left-21.5 top-6.25 size-4 opacity-30"
        width={16} height={16} />

        <div className="flex flex-col items-center px-4 pt-4">
          {/* Gauge */}
          <div className="relative w-full max-w-68.75">
            <svg viewBox="0 0 274 150" className="w-full">
              {/* Background segments */}
              {SEGMENT_COLORS.map((color, index) => {
                const startAngle = 180 - index * 36 + 2;
                const endAngle = 180 - (index + 1) * 36 - 2;
                return (
                  <path
                    key={color}
                    d={describeRingSegment(centerX, centerY, outerRadius, innerRadius, startAngle, endAngle)}
                    fill={color}
                    opacity={0.35}
                  />
                );
              })}

              {/* Active arc */}
              {score > 0 && (
                <path
                  d={describeRingSegment(
                    centerX,
                    centerY,
                    outerRadius,
                    innerRadius,
                    180,
                    180 - (score / 100) * 180,
                  )}
                  fill="var(--marketing-blue-700)"
                />
              )}

              {/* Needle */}
              <line
                x1={centerX}
                y1={centerY}
                x2={needleTip.x}
                y2={needleTip.y}
                stroke="#3b4a5f"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx={centerX} cy={centerY} r="5" fill="white" stroke="#3b4a5f" strokeWidth="2.5" />
              <circle cx={centerX} cy={centerY} r="2" fill="#3b4a5f" />
            </svg>
            {/* Score overlay */}
            <div className="absolute inset-0 flex items-center justify-center" style={{ transform: "translateY(10px)" }}>
              <span className="text-[28px] font-bold tracking-[-0.56px] text-(--marketing-blue-700)">
                {score}%
              </span>
            </div>
          </div>
        </div>

        {/* Goal label + TP bonus */}
        <div className="flex items-center justify-center gap-1.25 px-4 pb-2">
          <span className="text-[18px] font-medium leading-6.5 text-(--marketing-blue-700)">
            {goal.label}
          </span>
          <span className="text-[18px] text-(--dashboard-blue)">(</span>
          <span className="text-[18px] font-semibold text-(--dashboard-amber-dark)">
            +{goal.bonusTp}
          </span>
          <span className="text-[18px] text-(--dashboard-blue)">{" TP)"}</span>
        </div>

        {/* CTA — gold button */}
        <div className="p-4 pt-0">
          <Link
            href={goal.ctaHref}
            className={`flex w-full items-center justify-center gap-1.5 rounded-[10px] px-4.75 py-2 text-[16px] transition-opacity hover:opacity-90 ${
              completed
                ? "border border-green-600 bg-linear-to-t from-green-600 to-green-500 text-white"
                : "border border-(--dashboard-amber-dark) text-(--marketing-cream)"
            }`}
            style={
              !completed
                ? {
                    backgroundImage:
                      "linear-gradient(180deg, var(--dashboard-amber) 0%, var(--marketing-gold) 100%)",
                  }
                : undefined
            }
          >
            {goal.ctaLabel}
            <Image
              src="/icons/vuesax/arrow-right-dashboard.svg"
              alt=""
              className="size-5"
            width={20} height={20} />
          </Link>
        </div>
      </div>
    </div>
  );
}
