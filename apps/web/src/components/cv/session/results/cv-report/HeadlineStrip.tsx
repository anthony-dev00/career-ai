"use client";

/**
 * Headline strip — replaces the two-card Hero zone.
 *
 * Goal: a single horizontal row that answers in one glance:
 *   1. What's my score?
 *   2. What does that mean?
 *   3. What file is this and when?
 *
 * Three columns:
 *   - Big score + small "/100" + reaction emoji
 *   - Verdict sentence + plain-English helper + meta chips (status,
 *     streak, delta-vs-avg, personal-best)
 *   - File metadata on the far right
 *
 * Stacks vertically on small viewports.
 */

import Link from "next/link";
import { ArrowLeft, Flame, Sparkles, Star } from "lucide-react";

import { cn } from "@/lib/utils";
import type { MomentumStats } from "@/lib/insights/speech";

import { ConfettiBurst, useCountUp } from "./atoms";
import { categoryFromScore, formatDate, toneHex } from "./helpers";

type Category = ReturnType<typeof categoryFromScore>;

function statusFromScore(score: number | null): {
  label: string;
  tone: Category;
} {
  if (score === null) return { label: "Scoring…", tone: "none" };
  if (score >= 70) return { label: "Strong", tone: "strong" };
  if (score >= 45) return { label: "Watch", tone: "watch" };
  return { label: "Needs work", tone: "focus" };
}

export function HeadlineStrip({
  score,
  emoji,
  verdict,
  helper,
  fileName,
  createdAt,
  sectionsPresent,
  totalSections,
  /**
   * Trailing copy after the X/Y count. Defaults to "sections detected" so
   * the CV scout report keeps its old phrasing. Other modules pass their
   * own noun (e.g. "scenes completed" for Work Simulation).
   */
  sectionsLabel = "sections detected",
  momentum,
  isPersonalBest,
  delta,
  backHref,
}: {
  score: number | null;
  emoji: string;
  verdict: string;
  helper: string;
  fileName: string;
  createdAt: string;
  sectionsPresent: number;
  totalSections: number;
  sectionsLabel?: string;
  momentum: MomentumStats;
  isPersonalBest: boolean;
  delta: number | null;
  backHref: string;
}) {
  const status = statusFromScore(score);
  const animatedScore = useCountUp(score, 1000);

  return (
    <section className="relative overflow-hidden rounded-lg border border-[#E8EAEC] bg-white">
      {/* Personal-best confetti — fires once on mount when isPersonalBest is set */}
      <ConfettiBurst active={isPersonalBest} />

      {/* Top row: back link */}
      <div className="border-b border-[#E8EAEC] px-6 py-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#6B7280] transition-colors hover:text-[#2D3B45]"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Back to overview
        </Link>
      </div>

      {/* Main row — 3 columns desktop, stacked on mobile */}
      <div className="grid gap-6 px-6 py-6 lg:grid-cols-[auto_1fr_auto] lg:items-center">
        {/* Col 1 — big score */}
        <div className="flex items-end gap-3">
          <span
            className="text-[80px] font-semibold leading-none tabular-nums tracking-tight"
            style={{
              color: score === null ? "#9AA3AD" : toneHex(statusFromScore(score).tone),
            }}
          >
            {animatedScore === null ? "—" : animatedScore}
          </span>
          <div className="mb-2 flex flex-col items-start gap-1">
            <span className="text-[16px] font-medium leading-none text-[#6B7280]">
              /100
            </span>
            {emoji ? (
              <span className="text-[28px] leading-none" aria-hidden>
                {emoji}
              </span>
            ) : null}
          </div>
        </div>

        {/* Col 2 — verdict + meta chips */}
        <div className="min-w-0 space-y-2">
          <h1 className="text-[24px] font-semibold leading-tight tracking-tight text-[#2D3B45]">
            {verdict}
          </h1>
          {helper ? (
            <p className="text-[15px] leading-snug text-[#6B7280]">{helper}</p>
          ) : null}
          <MetaChips
            status={status}
            momentum={momentum}
            isPersonalBest={isPersonalBest}
            delta={delta}
          />
        </div>

        {/* Col 3 — file metadata */}
        <div className="space-y-1 text-right lg:text-right">
          <div className="text-[14px] font-semibold text-[#2D3B45]">
            {fileName}
          </div>
          <div className="text-[13px] text-[#6B7280]">
            {formatDate(createdAt)}
          </div>
          <div className="text-[13px] text-[#9AA3AD]">
            {sectionsPresent}/{totalSections} {sectionsLabel}
          </div>
        </div>
      </div>
    </section>
  );
}

function MetaChips({
  status,
  momentum,
  isPersonalBest,
  delta,
}: {
  status: { label: string; tone: Category };
  momentum: MomentumStats;
  isPersonalBest: boolean;
  delta: number | null;
}) {
  const chips: Array<{
    label: string;
    icon?: React.ReactNode;
    tone: "strong" | "watch" | "focus" | "info" | "neutral";
  }> = [
    {
      label: status.label,
      tone:
        status.tone === "strong"
          ? "strong"
          : status.tone === "watch"
            ? "watch"
            : status.tone === "focus"
              ? "focus"
              : "neutral",
    },
  ];
  if (isPersonalBest) {
    chips.push({
      label: "New personal best",
      icon: <Star className="size-3.5" aria-hidden />,
      tone: "strong",
    });
  }
  if (momentum.streakDays >= 2) {
    chips.push({
      label: `${momentum.streakDays}-day streak`,
      icon: <Flame className="size-3.5" aria-hidden />,
      tone: "info",
    });
  }
  if (delta !== null && delta >= 5 && !isPersonalBest) {
    chips.push({
      label: `+${delta} vs your average`,
      icon: <Sparkles className="size-3.5" aria-hidden />,
      tone: "strong",
    });
  }
  if (momentum.runsThisWeek >= 3) {
    chips.push({
      label: `${momentum.runsThisWeek} revisions this week`,
      icon: <Sparkles className="size-3.5" aria-hidden />,
      tone: "info",
    });
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((c, i) => (
        <MetaChip key={i} {...c} />
      ))}
    </div>
  );
}

function MetaChip({
  label,
  icon,
  tone,
}: {
  label: string;
  icon?: React.ReactNode;
  tone: "strong" | "watch" | "focus" | "info" | "neutral";
}) {
  const cls =
    tone === "strong"
      ? "border-[#A8DFB4] bg-[#E4F2E8] text-[#0B7B3E]"
      : tone === "watch"
        ? "border-[#F8D9BB] bg-[#FFEDDA] text-[#7A5A18]"
        : tone === "focus"
          ? "border-[#F4C4C7] bg-[#FCE4E5] text-[#A8323F]"
          : tone === "info"
            ? "border-[#9CC5E6] bg-[#EDF5FC] text-[#0056D2]"
            : "border-[#E8EAEC] bg-[#F8F9FA] text-[#2D3B45]";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-semibold",
        cls,
      )}
    >
      {icon}
      {label}
    </span>
  );
}
