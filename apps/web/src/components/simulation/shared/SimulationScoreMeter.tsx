"use client";

import React from "react";

function getScoreRingColor(score: number): string {
  if (score >= 80) return "#10b981";
  if (score >= 50) return "#f59e0b";
  return "#ef4444";
}

export function getScoreColor(score: number): string {
  if (score >= 80) return "text-emerald-600 bg-emerald-50";
  if (score >= 50) return "text-amber-600 bg-amber-50";
  return "text-red-600 bg-red-50";
}

interface SimulationScoreMeterProps {
  score: number | null;
  size?: "sm" | "md" | "lg";
  label?: string;
}

const sizeMap = {
  sm: {
    outer: 40,
    stroke: 3,
    textClass: "text-[10px]",
    labelClass: "text-[8px]",
  },
  md: {
    outer: 56,
    stroke: 4,
    textClass: "text-sm",
    labelClass: "text-[10px]",
  },
  lg: {
    outer: 80,
    stroke: 5,
    textClass: "text-xl",
    labelClass: "text-xs",
  },
};

export function SimulationScoreMeter({
  score,
  size = "md",
  label,
}: SimulationScoreMeterProps) {
  const { outer, stroke, textClass, labelClass } = sizeMap[size];
  const radius = (outer - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = score !== null ? Math.max(0, Math.min(100, score)) : 0;
  const offset = circumference - (pct / 100) * circumference;
  const color = score !== null ? getScoreRingColor(score) : "#d1d5db";

  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="relative" style={{ width: outer, height: outer }}>
        <svg width={outer} height={outer} className="block -rotate-90">
          <circle
            cx={outer / 2}
            cy={outer / 2}
            r={radius}
            fill="none"
            stroke="#e5e7eb"
            strokeWidth={stroke}
          />
          <circle
            cx={outer / 2}
            cy={outer / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className={`${textClass} text-foreground`}
            style={{ fontWeight: 700 }}
          >
            {score !== null ? Math.round(score) : "—"}
          </span>
        </div>
      </div>
      {label && (
        <span
          className={`${labelClass} text-muted-foreground`}
          style={{ fontWeight: 500 }}
        >
          {label}
        </span>
      )}
    </div>
  );
}
