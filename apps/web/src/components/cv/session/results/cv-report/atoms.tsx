"use client";

/**
 * Visual atoms shared by the scout report. Bigger primitives — body text
 * 14–16px, labels 13px, big numbers 22–28px. Generous padding.
 *
 * Animation primitives live here too so any zone can opt-in: `useCountUp`
 * for animated number tickers, `useReducedMotion` (re-exported from
 * framer-motion) for honoring OS settings, and `<ConfettiBurst>` for
 * personal-best celebrations.
 */

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

import { cn } from "@/lib/utils";
import { categoryFromScore, toneHex } from "./helpers";
import type { RecommendationItem } from "@/types/cv";

export { useReducedMotion };

/* ─── Animation primitives ─── */

/**
 * Animates a number from 0 to target on mount with ease-out cubic. Honors
 * `prefers-reduced-motion` — falls through to the target value with no
 * intermediate frames. Returns `null` if target is null (renders "—" in
 * callers).
 */
export function useCountUp(
  target: number | null | undefined,
  durationMs = 850,
): number | null {
  const reduce = useReducedMotion();
  const [value, setValue] = useState<number | null>(() => {
    if (target === null || target === undefined) return null;
    return reduce ? target : 0;
  });
  // Track the previous animated target so we re-run only when it changes.
  const lastTarget = useRef<number | null>(value);
  useEffect(() => {
    if (target === null || target === undefined) {
      setValue(null);
      lastTarget.current = null;
      return;
    }
    if (reduce) {
      setValue(target);
      lastTarget.current = target;
      return;
    }
    if (lastTarget.current === target) return;
    const from = lastTarget.current ?? 0;
    lastTarget.current = target;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(from + (target - from) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs, reduce]);
  return value;
}

/**
 * Subtle hover-lift wrapper. Applies a small `y` translate and shadow on
 * hover; framer-motion handles the spring. Used for clickable cards and
 * findings rows.
 */
export function HoverLift({
  children,
  className,
  enabled = true,
}: {
  children: React.ReactNode;
  className?: string;
  enabled?: boolean;
}) {
  if (!enabled) return <>{children}</>;
  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ type: "spring", stiffness: 400, damping: 22 }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * One-shot confetti burst rendered as 60 absolutely-positioned spans that
 * fly outward with framer-motion. Auto-unmounts after 2.4s. Honors reduced
 * motion (renders nothing).
 */
export function ConfettiBurst({ active }: { active: boolean }) {
  const reduce = useReducedMotion();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!active || reduce) return;
    const id = window.setTimeout(() => setDone(true), 2400);
    return () => window.clearTimeout(id);
  }, [active, reduce]);
  if (!active || reduce || done) return null;
  const colors = ["#0B7B3E", "#0056D2", "#CF4A00", "#A8323F", "#7A5A18"];
  const pieces = Array.from({ length: 60 }, (_, i) => {
    const angle = (i / 60) * Math.PI * 2 + Math.random() * 0.3;
    const distance = 140 + Math.random() * 180;
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance;
    const color = colors[i % colors.length];
    const delay = Math.random() * 0.05;
    const size = 6 + Math.random() * 6;
    return { x, y, color, delay, size, rot: Math.random() * 360 };
  });
  return (
    <div
      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-visible"
      aria-hidden
    >
      <div className="relative">
        {pieces.map((p, i) => (
          <motion.span
            key={i}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
            animate={{
              x: p.x,
              y: p.y + 60, // slight gravity
              opacity: 0,
              rotate: p.rot,
            }}
            transition={{
              duration: 1.6,
              delay: p.delay,
              ease: "easeOut",
            }}
            style={{
              position: "absolute",
              width: p.size,
              height: p.size,
              backgroundColor: p.color,
              borderRadius: 2,
            }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * One-shot scanner sweep. A vertical line crosses the container left → right
 * once, leaving cells lit briefly as it passes. Used over the RobotTest
 * heatmap to give an "ATS scanning your CV" moment. Auto-removes after the
 * sweep finishes.
 */
export function ScannerSweep({
  active = true,
  durationMs = 1400,
}: {
  active?: boolean;
  durationMs?: number;
}) {
  const reduce = useReducedMotion();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!active || reduce) return;
    const id = window.setTimeout(() => setDone(true), durationMs + 200);
    return () => window.clearTimeout(id);
  }, [active, reduce, durationMs]);
  if (!active || reduce || done) return null;
  return (
    <motion.div
      initial={{ x: "-10%", opacity: 0.9 }}
      animate={{ x: "110%", opacity: 0 }}
      transition={{ duration: durationMs / 1000, ease: "linear" }}
      className="pointer-events-none absolute inset-y-0 left-0 z-10"
      aria-hidden
    >
      <div
        className="h-full w-[80px]"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, rgba(0,86,210,0.10) 40%, rgba(0,86,210,0.35) 50%, rgba(0,86,210,0.10) 60%, transparent 100%)",
        }}
      />
    </motion.div>
  );
}

/* ─── Panel — outer card chrome ─── */

export function Panel({
  title,
  subtitle,
  badge,
  icon: Icon,
  children,
  tone,
}: {
  title?: string;
  subtitle?: string;
  badge?: string;
  icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  children: React.ReactNode;
  tone?: "danger" | "info" | "default";
}) {
  const borderClass =
    tone === "danger"
      ? "border-[#FDE6E8]"
      : tone === "info"
        ? "border-[#9CC5E6]"
        : "border-[#E8EAEC]";
  return (
    <section
      className={cn("overflow-hidden rounded-lg border bg-white", borderClass)}
    >
      {title ? (
        <div className="flex items-center justify-between gap-3 border-b border-[#E8EAEC] px-6 py-4">
          <div className="flex items-center gap-2.5">
            {Icon ? (
              <Icon className="size-5 text-[#6B7280]" aria-hidden />
            ) : null}
            <div>
              <h2 className="text-[20px] font-semibold leading-tight tracking-tight text-[#2D3B45]">
                {title}
              </h2>
              {subtitle ? (
                <p className="mt-0.5 text-[14px] leading-snug text-[#6B7280]">
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>
          {badge ? (
            <span className="inline-flex min-w-[32px] items-center justify-center rounded-full bg-[#EDEEF0] px-3 py-1 text-[14px] font-semibold tabular-nums text-[#2D3B45]">
              {badge}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="p-6">{children}</div>
    </section>
  );
}

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
      {children}
    </p>
  );
}

/* ─── MiniBar — labelled progress with category tone ─── */

export function MiniBar({
  label,
  value,
  max = 1,
  format = "pct",
  invert = false,
}: {
  label: string;
  value: number | null | undefined;
  max?: number;
  format?: "pct" | "raw";
  invert?: boolean;
}) {
  const v = typeof value === "number" ? value : null;
  const pct = v === null ? 0 : Math.max(0, Math.min(100, (v / max) * 100));
  const score = invert ? 100 - pct : pct;
  const cat = categoryFromScore(v === null ? null : Math.round(score));
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
          {label}
        </span>
        <span
          className="text-[15px] font-semibold tabular-nums"
          style={{ color: v === null ? "#9AA3AD" : toneHex(cat) }}
        >
          {v === null
            ? "—"
            : format === "pct"
              ? `${Math.round(pct)}%`
              : v.toFixed(2)}
        </span>
      </div>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#EDEEF0]">
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${pct}%`, backgroundColor: toneHex(cat) }}
        />
      </div>
    </div>
  );
}

/* ─── TrafficLight — categorical signal ─── */

export function TrafficLight({
  label,
  level,
}: {
  label: string;
  level: "low" | "medium" | "high" | null | undefined;
}) {
  const tone =
    level === "high"
      ? "strong"
      : level === "medium"
        ? "watch"
        : level === "low"
          ? "focus"
          : "none";
  const display =
    level === "high"
      ? "Strong"
      : level === "medium"
        ? "OK"
        : level === "low"
          ? "Weak"
          : "—";
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-[#E8EAEC] bg-[#F8F9FA] px-4 py-3">
      <span className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
        {label}
      </span>
      <span
        className="inline-flex items-center gap-2 text-[14px] font-semibold"
        style={{ color: toneHex(tone) }}
      >
        <span
          className="inline-block size-2.5 rounded-full"
          style={{ backgroundColor: toneHex(tone) }}
          aria-hidden
        />
        {display}
      </span>
    </div>
  );
}

export function FlagChip({
  children,
  tone = "danger",
}: {
  children: React.ReactNode;
  tone?: "danger" | "warn" | "neutral";
}) {
  const cls =
    tone === "danger"
      ? "bg-[#FCE4E5] text-[#A8323F]"
      : tone === "warn"
        ? "bg-[#FBF4E5] text-[#7A5A18]"
        : "bg-[#EDEEF0] text-[#2D3B45]";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium",
        cls,
      )}
    >
      {children}
    </span>
  );
}

export function TagChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md border border-[#E8EAEC] bg-white px-2.5 py-1 text-[13px] font-medium text-[#2D3B45]">
      {children}
    </span>
  );
}

export function ListBlock({
  title,
  items,
  emptyLabel,
  tone = "neutral",
}: {
  title: string;
  items: string[] | undefined;
  emptyLabel?: string;
  tone?: "danger" | "neutral" | "info";
}) {
  if (!items || items.length === 0) {
    return emptyLabel ? (
      <p className="text-[14px] text-[#6B7280]">{emptyLabel}</p>
    ) : null;
  }
  return (
    <div className="space-y-2">
      <FieldLabel>{title}</FieldLabel>
      <div className="flex flex-wrap gap-2">
        {items.map((it, i) => (
          <FlagChip
            key={i}
            tone={
              tone === "info"
                ? "neutral"
                : tone === "danger"
                  ? "danger"
                  : "neutral"
            }
          >
            {it}
          </FlagChip>
        ))}
      </div>
    </div>
  );
}

export function NotScored() {
  return (
    <div className="flex items-center gap-2 text-[14px] text-[#9AA3AD]">
      <span
        className="inline-block size-2.5 rounded-full bg-[#C7CDD1]"
        aria-hidden
      />
      Not scored yet
    </div>
  );
}

/**
 * SVG semicircle score gauge. Three color bands (red / orange / green).
 * Centered value text. No misleading axis ticks.
 */
export function ScoreGauge({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) {
    return (
      <div className="flex h-24 items-center justify-center">
        <NotScored />
      </div>
    );
  }
  const v = Math.max(0, Math.min(100, value));
  const size = 160;
  const stroke = 16;
  const r = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const semi = Math.PI * r;
  const arcPath = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  const bandLen = (pct: number) => (pct / 100) * semi;
  const valLen = bandLen(v);
  const valColor = v >= 70 ? "#0B7B3E" : v >= 45 ? "#CF4A00" : "#C7000A";

  return (
    <div className="relative h-24 w-full">
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${size} ${size / 2 + 16}`}
        className="overflow-visible"
        aria-hidden
      >
        <path
          d={arcPath}
          stroke="#F4C4C7"
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${bandLen(45)} ${semi}`}
        />
        <path
          d={arcPath}
          stroke="#F8D9BB"
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${bandLen(70 - 45)} ${semi}`}
          strokeDashoffset={-bandLen(45)}
        />
        <path
          d={arcPath}
          stroke="#C7E9D2"
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${bandLen(100 - 70)} ${semi}`}
          strokeDashoffset={-bandLen(70)}
        />
        <path
          d={arcPath}
          stroke={valColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${valLen} ${semi}`}
          style={{ transition: "stroke-dasharray 600ms ease" }}
        />
        <text
          x={cx}
          y={cy - 4}
          textAnchor="middle"
          fontSize="28"
          fontWeight="700"
          fill="#2D3B45"
          className="tabular-nums"
        >
          {Math.round(v)}
        </text>
        <text
          x={cx}
          y={cy + 14}
          textAnchor="middle"
          fontSize="11"
          fill="#9AA3AD"
          letterSpacing="0.08em"
        >
          /100
        </text>
      </svg>
    </div>
  );
}

/**
 * SVG donut ring. Used in place of Tremor's DonutChart (which rendered
 * black under Tailwind v4 in this app).
 */
export function RingDonut({
  valuePct,
  color,
  size = 96,
  stroke = 12,
  label,
}: {
  valuePct: number;
  color: string;
  size?: number;
  stroke?: number;
  label?: string;
}) {
  const v = Math.max(0, Math.min(100, valuePct));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - v / 100);
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="#EDEEF0"
          strokeWidth={stroke}
          fill="none"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 600ms ease" }}
        />
      </svg>
      {label ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[18px] font-semibold tabular-nums text-[#2D3B45]">
            {label}
          </span>
        </div>
      ) : null}
    </div>
  );
}

/* ─── Priority class helper re-exported for callers ─── */

export function priorityChipClass(p: RecommendationItem["priority"]): string {
  switch (p) {
    case "critical":
    case "high":
      return "bg-[#FCE4E5] text-[#A8323F]";
    case "medium":
      return "bg-[#FBF4E5] text-[#7A5A18]";
    case "low":
      return "bg-[#E0EBF5] text-[#0770A3]";
    default:
      return "bg-[#EDEEF0] text-[#6B7780]";
  }
}
