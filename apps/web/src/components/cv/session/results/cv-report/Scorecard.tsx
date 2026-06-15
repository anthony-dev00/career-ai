"use client";

/**
 * Scorecard — replaces the 6-up Vital signs strip.
 *
 * Four same-shape tiles in a row, plain English labels, no per-tile chart
 * variation. CarFax-style: same visual rhythm row-to-row so the eye can
 * compare numbers, not parse different chart types.
 *
 * Tile shape:
 *   ┌──────────────────────────────────┐
 *   │ LABEL                            │
 *   │ Plain English hint               │
 *   │                                  │
 *   │  ▌▌▌▌▌▌▌▌▌▌▌▌▌▌▌  100/100      │
 *   │                                  │
 *   │  Strong                          │
 *   └──────────────────────────────────┘
 *
 * Below the 4 tiles, a "Bonus stats" row shows reading-grade ladder and
 * repeated-bullet count — secondary signals that don't deserve a full tile.
 */

import { cn } from "@/lib/utils";
import type { CVAnalysisBundle } from "@/types/cv";

import { useCountUp } from "./atoms";
import { categoryFromScore, toneHex } from "./helpers";

export function Scorecard({
  overall,
}: {
  overall: CVAnalysisBundle["overall"] | null | undefined;
}) {
  const writing = overall?.bullet_quality_score ?? null;
  const match = overall?.role_alignment_score ?? null;
  const numbers =
    overall?.impact_density === null || overall?.impact_density === undefined
      ? null
      : Math.round(overall.impact_density * 100);
  const verbs =
    overall?.action_verb_diversity === null ||
    overall?.action_verb_diversity === undefined
      ? null
      : Math.round(overall.action_verb_diversity * 100);
  const grade = overall?.readability_grade ?? null;
  const dup = overall?.redundant_bullets_count ?? null;

  return (
    <section className="rounded-lg border border-[#E8EAEC] bg-white">
      <header className="border-b border-[#E8EAEC] px-6 py-4">
        <h2 className="text-[20px] font-semibold leading-tight tracking-tight text-[#2D3B45]">
          Scorecard
        </h2>
        <p className="mt-1 text-[14px] leading-snug text-[#6B7280]">
          The four numbers that move your overall score the most. Each is
          0–100. Higher is better.
        </p>
      </header>

      <div className="p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Tile
            label="Writing quality"
            hint="How strong each line reads."
            value={writing}
            unit="/100"
          />
          <Tile
            label="Match to target role"
            hint="Keywords + responsibilities matching."
            value={match}
            unit="/100"
          />
          <Tile
            label="Numbers in bullets"
            hint="% of bullets that include numbers."
            value={numbers}
            unit="%"
          />
          <Tile
            label="Variety of action verbs"
            hint="How many different action verbs you use."
            value={verbs}
            unit="%"
          />
        </div>

        <BonusRow grade={grade} duplicates={dup} />
      </div>
    </section>
  );
}

function Tile({
  label,
  hint,
  value,
  unit,
}: {
  label: string;
  hint: string;
  value: number | null;
  unit: string;
}) {
  const cat = categoryFromScore(value);
  const tone = toneHex(cat);
  const word =
    cat === "strong"
      ? "Strong"
      : cat === "watch"
        ? "Watch"
        : cat === "focus"
          ? "Needs work"
          : "Not scored";
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value));
  const animated = useCountUp(value);

  return (
    <article className="rounded-lg border border-[#E8EAEC] bg-white p-5">
      <div className="space-y-1">
        <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
          {label}
        </p>
        <p className="text-[13px] leading-snug text-[#9AA3AD]">{hint}</p>
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-3">
        <span
          className="text-[40px] font-semibold leading-none tabular-nums tracking-tight"
          style={{ color: value === null ? "#9AA3AD" : tone }}
        >
          {animated === null ? "—" : animated}
        </span>
        <span className="text-[14px] font-medium text-[#9AA3AD]">{unit}</span>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#EDEEF0]">
        <div
          className="h-full rounded-full transition-[width] duration-700"
          style={{ width: `${pct}%`, backgroundColor: tone }}
        />
      </div>

      <p
        className="mt-3 text-[14px] font-semibold"
        style={{ color: value === null ? "#9AA3AD" : tone }}
      >
        {word}
      </p>
    </article>
  );
}

function BonusRow({
  grade,
  duplicates,
}: {
  grade: number | null;
  duplicates: number | null;
}) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-md border border-[#E8EAEC] bg-[#F8F9FA] px-5 py-3">
      {/* Reading grade */}
      <div className="flex items-center gap-3">
        <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
          Reading grade
        </span>
        {grade === null ? (
          <span className="text-[14px] text-[#9AA3AD]">Not scored yet</span>
        ) : (
          <>
            <ReadingLadder grade={grade} />
            <span className="text-[15px] font-semibold tabular-nums text-[#2D3B45]">
              Grade {grade.toFixed(1).replace(/\.0$/, "")}
            </span>
            <span className="text-[12px] text-[#9AA3AD]">
              (lower = easier)
            </span>
          </>
        )}
      </div>

      <span className="hidden h-5 w-px bg-[#E8EAEC] sm:inline-block" aria-hidden />

      {/* Repeated bullets */}
      <div className="flex items-center gap-3">
        <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
          Repeated bullets
        </span>
        <span
          className={cn(
            "inline-flex size-7 items-center justify-center rounded-md text-[14px] font-semibold tabular-nums",
            duplicates === null
              ? "bg-[#EDEEF0] text-[#6B7280]"
              : duplicates === 0
                ? "bg-[#E4F2E8] text-[#0B7B3E]"
                : duplicates <= 2
                  ? "bg-[#FFEDDA] text-[#CF4A00]"
                  : "bg-[#FCE4E5] text-[#C7000A]",
          )}
        >
          {duplicates === null ? "—" : duplicates}
        </span>
        <span className="text-[14px] text-[#6B7280]">
          {duplicates === null
            ? "Not scored yet"
            : duplicates === 0
              ? "Clean copy."
              : duplicates === 1
                ? "1 repeated bullet — merge or cut."
                : `${duplicates} repeated bullets — merge or cut.`}
        </span>
      </div>
    </div>
  );
}

function ReadingLadder({ grade }: { grade: number }) {
  const stepsFilled = Math.min(6, Math.max(0, Math.round(grade - 4)));
  const tone =
    stepsFilled <= 2 ? "#0B7B3E" : stepsFilled <= 4 ? "#CF4A00" : "#C7000A";
  return (
    <div className="flex items-end gap-1">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="rounded-sm"
          style={{
            width: 8,
            height: 8 + i * 4,
            backgroundColor: i < stepsFilled ? tone : "#EDEEF0",
          }}
        />
      ))}
    </div>
  );
}
