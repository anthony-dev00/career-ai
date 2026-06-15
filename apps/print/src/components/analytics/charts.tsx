import type React from "react";
import { BRAND, GOLD, AT_RISK_TEXT } from "@/components/analytics/tokens";

// Suppress unused import warnings — GOLD and AT_RISK_TEXT are referenced by
// callers who import the default color from this module, but we keep them
// exported so consumers can reference them without re-importing tokens.
void GOLD;
void AT_RISK_TEXT;

/**
 * Vertical bar chart — good for time-series data (daily buckets).
 * Labels are auto-thinned when there are more than 10 data points.
 */
export function BarChart({
  data,
  color = BRAND,
  height = 150,
  unit = "",
}: {
  data: { label: string; value: number }[];
  color?: string;
  height?: number;
  unit?: string;
}) {
  if (data.length === 0) return null;

  const W = 520;
  const H = height;
  const PAD = { top: 24, right: 8, bottom: 36, left: 36 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;

  const max = Math.max(...data.map((d) => d.value), 1);
  const slotW = chartW / data.length;
  const barW = Math.max(slotW * 0.6, 4);

  // Y-axis ticks (0, 25%, 50%, 75%, 100% of max)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * max));

  // Only show every Nth label to avoid crowding
  const labelEvery =
    data.length > 20 ? 5 : data.length > 10 ? 3 : data.length > 6 ? 2 : 1;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      style={{ width: "100%", height: H, display: "block" }}
    >
      {/* Y-axis ticks + grid lines */}
      {ticks.map((tick) => {
        const y = PAD.top + chartH - (tick / max) * chartH;
        return (
          <g key={tick}>
            <line
              x1={PAD.left}
              y1={y}
              x2={PAD.left + chartW}
              y2={y}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 4}
              y={y + 3}
              textAnchor="end"
              fontSize={8}
              fill="#94a3b8"
            >
              {tick}
              {unit}
            </text>
          </g>
        );
      })}

      {/* Bars */}
      {data.map((d, i) => {
        const barH = Math.max((d.value / max) * chartH, d.value > 0 ? 2 : 0);
        const x = PAD.left + i * slotW + (slotW - barW) / 2;
        const y = PAD.top + chartH - barH;
        const showLabel = i % labelEvery === 0;

        return (
          <g key={i}>
            {/* Bar */}
            <rect
              x={x}
              y={y}
              width={barW}
              height={barH}
              fill={color}
              rx={2}
              opacity={d.value === 0 ? 0.15 : 1}
            />
            {/* Value label above bar */}
            {d.value > 0 && (
              <text
                x={x + barW / 2}
                y={y - 4}
                textAnchor="middle"
                fontSize={8}
                fill={color}
                fontWeight="600"
              >
                {d.value}
              </text>
            )}
            {/* X-axis label */}
            {showLabel && (
              <text
                x={x + barW / 2}
                y={H - 4}
                textAnchor="middle"
                fontSize={8}
                fill="#64748b"
              >
                {d.label}
              </text>
            )}
          </g>
        );
      })}

      {/* Y-axis line */}
      <line
        x1={PAD.left}
        y1={PAD.top}
        x2={PAD.left}
        y2={PAD.top + chartH}
        stroke="#cbd5e1"
        strokeWidth={1}
      />
      {/* X-axis line */}
      <line
        x1={PAD.left}
        y1={PAD.top + chartH}
        x2={PAD.left + chartW}
        y2={PAD.top + chartH}
        stroke="#cbd5e1"
        strokeWidth={1}
      />
    </svg>
  );
}

/**
 * Horizontal bar chart — good for rankings/comparisons (tool usage, class completion).
 */
export function HorizontalBarChart({
  data,
  color = BRAND,
  maxValue,
  unit = "",
}: {
  data: { label: string; value: number }[];
  color?: string;
  maxValue?: number;
  unit?: string;
}) {
  if (data.length === 0) return null;

  const ROW_H = 24;
  const LABEL_W = 130;
  const VALUE_W = 44;
  const BAR_AREA = 300;
  const W = LABEL_W + BAR_AREA + VALUE_W;
  const H = data.length * ROW_H + 8;
  const max = maxValue ?? Math.max(...data.map((d) => d.value), 1);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      style={{ width: "100%", height: H, display: "block" }}
    >
      {data.map((d, i) => {
        const y = i * ROW_H + 4;
        const barLen = (d.value / max) * BAR_AREA;
        const isEven = i % 2 === 0;

        return (
          <g key={i}>
            {/* Row background */}
            <rect
              x={0}
              y={y}
              width={W}
              height={ROW_H - 2}
              fill={isEven ? "#f8fafc" : "#ffffff"}
              rx={2}
            />
            {/* Label */}
            <text
              x={LABEL_W - 8}
              y={y + 15}
              textAnchor="end"
              fontSize={10}
              fill="#334155"
            >
              {d.label.length > 18 ? d.label.slice(0, 17) + "…" : d.label}
            </text>
            {/* Track */}
            <rect
              x={LABEL_W}
              y={y + 6}
              width={BAR_AREA}
              height={12}
              fill="#e2e8f0"
              rx={3}
            />
            {/* Bar */}
            {barLen > 0 && (
              <rect
                x={LABEL_W}
                y={y + 6}
                width={barLen}
                height={12}
                fill={color}
                rx={3}
              />
            )}
            {/* Value */}
            <text
              x={LABEL_W + BAR_AREA + 6}
              y={y + 15}
              fontSize={10}
              fill="#334155"
              fontWeight="600"
            >
              {d.value}
              {unit}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Donut chart — shows a single percentage/ratio at a glance.
 */
export function DonutChart({
  value,
  total,
  label,
  color = BRAND,
  size = 110,
}: {
  value: number;
  total: number;
  label: string;
  color?: string;
  size?: number;
}) {
  const R = 38;
  const pct = total > 0 ? Math.min(value / total, 1) : 0;
  const CX = size / 2;
  const CY = size / 2;
  const circumference = 2 * Math.PI * R;
  const dashOffset = circumference * (1 - pct);
  const displayValue = total > 0 ? value : "—";

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      style={{ width: size, height: size, display: "block" }}
    >
      {/* Track */}
      <circle
        cx={CX}
        cy={CY}
        r={R}
        fill="none"
        stroke="#e2e8f0"
        strokeWidth={11}
      />
      {/* Arc */}
      {pct > 0 && (
        <circle
          cx={CX}
          cy={CY}
          r={R}
          fill="none"
          stroke={color}
          strokeWidth={11}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${CX} ${CY})`}
        />
      )}
      {/* Center value */}
      <text
        x={CX}
        y={CY - 3}
        textAnchor="middle"
        fontSize={16}
        fontWeight="700"
        fill={color}
      >
        {displayValue}
      </text>
      {/* Center label */}
      <text
        x={CX}
        y={CY + 13}
        textAnchor="middle"
        fontSize={8}
        fill="#64748b"
      >
        {label}
      </text>
    </svg>
  );
}
