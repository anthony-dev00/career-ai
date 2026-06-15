"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Pill } from "@instructure/ui";

import type {
  CurriculumOverviewContext,
  CurriculumOverviewUnit,
} from "@/lib/curriculum/types";

// Accent palette was removed — per design feedback the per-module color
// rotation was dropped for a calmer surface. `accents.ts` now only
// exports `NEXT_ACTION_BG` (consumed by CourseHomeHero).
import { formatNextDue, unitHref } from "./utils";

interface ModuleProgressRowProps {
  unit: CurriculumOverviewUnit;
  context: CurriculumOverviewContext;
  index: number;
  isLast: boolean;
  /** Initial expanded state. Defaults to true for the first unlocked unit. */
  defaultOpen?: boolean;
}

type PillColor = "success" | "info" | "danger";

interface ChipDescriptor {
  label: string;
  /** When undefined, render a muted neutral chip instead of Canvas Pill
      (Pill with no color defaults to the primary tone, which reads as
      "in progress" — wrong signal for a locked module). */
  color?: PillColor;
}

function chipFor(
  lockState: CurriculumOverviewUnit["lockState"],
  hasOverdue: boolean,
): ChipDescriptor | null {
  if (hasOverdue && lockState !== "locked") {
    return { label: "Overdue", color: "danger" };
  }
  if (lockState === "completed") {
    return { label: "Done", color: "success" };
  }
  if (lockState === "unlocked") {
    return { label: "In progress", color: "info" };
  }
  return { label: "Locked" }; // muted/neutral — rendered via NeutralChip
}

function NeutralChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.03em] text-neutral-500">
      {label}
    </span>
  );
}

export function ModuleProgressRow({
  unit,
  context,
  index,
  isLast: _isLast,
  defaultOpen = false,
}: ModuleProgressRowProps) {
  const [open, setOpen] = useState(defaultOpen);
  const isClass = context.kind === "class";
  const href = unitHref(unit, context);
  const hasOverdue = isClass && unit.hasOverdueIncomplete === true;
  const isLocked = unit.lockState === "locked";
  const isCurrent =
    isClass && unit.lockState === "unlocked" && !hasOverdue;
  const chip = chipFor(unit.lockState, hasOverdue);

  // Only render progress when we actually have a per-student lesson count.
  // The class overview page omits `lessonsCompleted` for teachers/org
  // admins, so we'd otherwise show a misleading "0/N" pip strip for staff.
  const hasLessonsCompleted = unit.lessonsCompleted !== undefined;
  const lessonsDone = unit.lessonsCompleted ?? 0;
  const lessonsTotal = unit.lessonCount;
  const showProgress = isClass && hasLessonsCompleted && lessonsTotal > 0;

  const pipCount = Math.min(5, Math.max(lessonsTotal, 1));
  const filledPips = Math.round(
    (lessonsDone / Math.max(lessonsTotal, 1)) * pipCount,
  );

  return (
    <section
      data-state={open ? "open" : "closed"}
      className={`relative overflow-hidden rounded-md border bg-white transition-all duration-150 ${
        isCurrent
          ? "border-transparent shadow-[0_0_0_2px_#0E68B3,0_1px_2px_rgba(15,27,42,0.06)]"
          : "border-neutral-200"
      } ${isLocked ? "bg-[#FBFCFD]" : ""}`}
    >
      <button
        type="button"
        onClick={() => {
          if (!isLocked) setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-disabled={isLocked || undefined}
        aria-label={`Module ${index + 1}: ${unit.name} (${unit.lockState}${
          hasOverdue ? ", overdue" : ""
        })`}
        className={`grid w-full grid-cols-[auto_1fr_auto_auto] items-center gap-3.5 px-4 py-3.5 text-left ${
          isLocked
            ? "cursor-not-allowed"
            : "cursor-pointer hover:bg-neutral-50/60"
        } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2`}
      >
        {/* Index pill — neutral, stacked "WEEK" over "01". Single tone for
            all modules so the rotating accent doesn't add visual noise. */}
        <span
          aria-hidden
          className={`inline-flex h-9 w-9 shrink-0 flex-col items-center justify-center gap-px rounded-md border leading-none ${
            isLocked
              ? "border-neutral-200 bg-neutral-50 text-neutral-500"
              : "border-neutral-200 bg-neutral-50 text-neutral-700"
          }`}
        >
          <small className="text-[8px] font-bold uppercase tracking-[0.06em] opacity-70">
            Week
          </small>
          <strong className="text-[14px] font-bold">
            {String(index + 1).padStart(2, "0")}
          </strong>
        </span>

        {/* Body */}
        <div className="flex min-w-0 flex-col gap-1">
          <span
            className={`text-[15px] font-bold ${
              isLocked ? "text-neutral-500" : "text-[#2B3B45]"
            }`}
          >
            {unit.name}
          </span>
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-neutral-500">
            {chip ? (
              chip.color ? (
                <Pill color={chip.color}>{chip.label}</Pill>
              ) : (
                <NeutralChip label={chip.label} />
              )
            ) : null}
            <span>
              {lessonsTotal} lesson{lessonsTotal === 1 ? "" : "s"}
            </span>
            {/* TEKS is a state-compliance mapping for staff. Students see
                noise — keep it scoped to template (teacher/admin) context. */}
            {unit.teksCode && context.kind !== "class" ? (
              <>
                <span
                  aria-hidden
                  className="h-0.75 w-0.75 rounded-full bg-current opacity-40"
                />
                <span>{unit.teksCode}</span>
              </>
            ) : null}
            {!hasOverdue && isClass && unit.earliestIncompleteDueDate ? (
              <>
                <span
                  aria-hidden
                  className="h-0.75 w-0.75 rounded-full bg-current opacity-40"
                />
                <span>
                  Due {formatNextDue(unit.earliestIncompleteDueDate)}
                </span>
              </>
            ) : null}
          </div>
        </div>

        {/* Progress pips — single neutral tone for filled, lighter for empty.
            Removed the per-module accent so the visual stays calm. */}
        {showProgress ? (
          <div className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[12px] text-neutral-500">
            <span className="inline-flex gap-0.75" aria-hidden>
              {Array.from({ length: pipCount }).map((_, i) => (
                <span
                  key={i}
                  className={`h-1 w-3.5 rounded-full ${
                    i < filledPips ? "bg-blue-700" : "bg-neutral-200"
                  }`}
                />
              ))}
            </span>
            <span>
              {lessonsDone}/{lessonsTotal}
            </span>
          </div>
        ) : (
          <div />
        )}

        {/* Chevron */}
        <span
          aria-hidden
          className={`inline-flex h-6 w-6 items-center justify-center text-neutral-400 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          } ${isLocked ? "opacity-50" : ""}`}
        >
          <ChevronDown className="h-4 w-4" strokeWidth={2.5} />
        </span>
      </button>

      {/* Expanded content — accordion */}
      <div
        className={`grid transition-[grid-template-rows] duration-200 ease-out ${
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden border-t border-neutral-200">
          <div className="flex flex-col gap-3 px-4 py-3 pl-15.5">
            {unit.description ? (
              <p className="text-[12px] text-neutral-600">
                {unit.description}
              </p>
            ) : null}
            <Link
              href={isLocked ? "#" : href}
              aria-disabled={isLocked || undefined}
              tabIndex={isLocked ? -1 : undefined}
              className={`inline-flex w-fit items-center gap-1.5 rounded border px-3 py-1.5 text-[12px] font-bold transition-colors ${
                isLocked
                  ? "cursor-not-allowed border-neutral-200 bg-neutral-50 text-neutral-400"
                  : "border-neutral-200 bg-white text-[#2B3B45] hover:border-neutral-300 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
              }`}
              onClick={(e) => {
                if (isLocked) e.preventDefault();
              }}
            >
              {isLocked
                ? "Unlocks later"
                : `Open ${lessonsTotal} lesson${lessonsTotal === 1 ? "" : "s"}`}
              {!isLocked ? (
                <ArrowRight aria-hidden className="h-3 w-3" strokeWidth={2.5} />
              ) : null}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
