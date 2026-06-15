"use client";

import Link from "next/link";
import { ArrowRight, Eye, Play } from "lucide-react";
import { Heading, Text, View } from "@instructure/ui";

import type {
  CurriculumOverviewContext,
  CurriculumOverviewUnit,
} from "@/lib/curriculum/types";

import { NEXT_ACTION_BG } from "./accents";
import { ProgressRing } from "./ProgressRing";
import type { NextActionState } from "./types";
import { teacherInitials } from "./utils";

interface CourseHomeHeroProps {
  context: CurriculumOverviewContext;
  title: string;
  subtitle: string;
  /** For class context: e.g. curriculum/template name shown in the kicker. */
  programName?: string;
  /** All units for the class — used to derive the kicker status indicator. */
  units?: CurriculumOverviewUnit[];
  totalCount: number;
  completedCount: number;
  progressPct: number;
  nextAction?: NextActionState;
  /** Total lessons across all units, used in the meta strip. */
  totalLessons?: number;
}

function deriveStatus(units: CurriculumOverviewUnit[] | undefined): string {
  if (!units || units.length === 0) return "Not started";
  const completed = units.filter((u) => u.lockState === "completed").length;
  if (completed === units.length) return "Complete";
  const allLocked = units.every((u) => u.lockState === "locked");
  if (allLocked) return "Not started";
  return "In progress";
}

function nextActionCopy(nextAction?: NextActionState):
  | {
      kicker: string;
      title: string;
      sub: string;
      cta: string;
      href: string;
    }
  | null {
  if (!nextAction) return null;
  switch (nextAction.kind) {
    case "catch-up":
      return {
        kicker: "Catch up",
        title: nextAction.unitName,
        sub: "You have overdue work in this module",
        cta: "Catch up",
        href: nextAction.href,
      };
    case "continue":
      return {
        kicker: "Pick up where you left off",
        title: nextAction.unitName,
        sub: "Continue this module",
        cta: "Continue",
        href: nextAction.href,
      };
    case "review":
      return {
        kicker: "All caught up",
        title: nextAction.unitName,
        sub: "Revisit the first module for a refresher",
        cta: "Review",
        href: nextAction.href,
      };
    case "wait":
    case "empty":
    case "preview-only":
      return null;
  }
}

export function CourseHomeHero({
  context,
  title,
  subtitle,
  programName,
  units,
  totalCount,
  completedCount,
  progressPct,
  nextAction,
  totalLessons,
}: CourseHomeHeroProps) {
  const isClass = context.kind === "class";
  const next = isClass ? nextActionCopy(nextAction) : null;
  const status = isClass ? deriveStatus(units) : "Preview";
  const kickerProgram = programName ?? (isClass ? "Curriculum" : "Template");

  return (
    <section
      className="grid grid-cols-1 items-center gap-6 overflow-hidden rounded-lg border border-neutral-200 bg-white px-5 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:px-6 lg:grid-cols-[minmax(0,1fr)_auto]"
      aria-label={isClass ? "Class overview" : "Curriculum preview"}
    >
      {/* Left column */}
      <div className="flex min-w-0 flex-col gap-2.5">
        {/* Kicker — calm uppercase eyebrow with bullet separator */}
        <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-neutral-500">
          {kickerProgram}
          <span aria-hidden className="mx-1.5 opacity-50">·</span>
          <span className="text-neutral-700">{status}</span>
        </div>

        {/* Title — Canvas Heading for consistent typography across student
            curriculum pages. */}
        <Heading level="h1" as="h1" margin="0">
          {title}
        </Heading>

        {/* Meta */}
        <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-neutral-500">
          {isClass ? (
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#E0EBF5] text-[9px] font-bold text-[#0E68B3]"
              >
                {teacherInitials(context.teacherName)}
              </span>
              Taught by {context.teacherName}
            </span>
          ) : (
            <span>{subtitle}</span>
          )}
          {isClass ? (
            <>
              <span aria-hidden className="h-0.75 w-0.75 rounded-full bg-current opacity-40" />
              <span>
                {totalCount} module{totalCount === 1 ? "" : "s"}
                {totalLessons !== undefined
                  ? ` · ${totalLessons} lesson${totalLessons === 1 ? "" : "s"}`
                  : null}
              </span>
            </>
          ) : null}
        </div>

        {/* Next action panel — class context only */}
        {next ? (
          <div
            className="mt-1.5 flex items-center gap-3 rounded border border-neutral-200 px-3.5 py-3"
            style={{ background: NEXT_ACTION_BG }}
          >
            <span
              aria-hidden
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-neutral-200 bg-white text-[#7C3AED]"
            >
              <Play className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-neutral-500">
                {next.kicker}
              </div>
              <div className="mt-px text-[15px] font-bold leading-tight text-[#2B3B45]">
                {next.title}
              </div>
              <div className="mt-px text-[12px] text-neutral-500">
                {next.sub}
              </div>
            </div>
            <Link
              href={next.href}
              className="inline-flex shrink-0 items-center gap-1.5 self-center rounded border border-[#0E68B3] bg-[#0E68B3] px-3.5 py-2 text-[13px] font-bold whitespace-nowrap text-white transition-colors hover:border-[#0A5A9E] hover:bg-[#0A5A9E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E68B3] focus-visible:ring-offset-2"
            >
              {next.cta}
              <ArrowRight aria-hidden className="h-3.5 w-3.5" strokeWidth={2.5} />
            </Link>
          </div>
        ) : null}

        {/* Template-context preview banner */}
        {context.kind === "template" ? (
          <View
            as="div"
            role="status"
            background="primary"
            borderWidth="small"
            borderColor="warning"
            borderRadius="medium"
            padding="small medium"
            margin="x-small 0 0 0"
          >
            <div className="flex items-start gap-3">
              <Eye
                aria-hidden
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
              />
              <div className="min-w-0">
                <Text weight="bold" size="small">
                  Preview Mode — {context.templateName}
                </Text>
                <Text size="small" color="secondary" as="p">
                  This is a read-only preview. Unit progress and completions
                  are not tracked here. To start learning, join a class that
                  uses this curriculum.
                </Text>
              </div>
            </div>
          </View>
        ) : null}
      </div>

      {/* Right column — progress ring (class context only) */}
      {isClass && totalCount > 0 ? (
        <div className="flex shrink-0 flex-col items-center gap-2 border-l border-neutral-200 pl-6 pr-2">
          <ProgressRing
            percent={progressPct}
            caption={`${completedCount} of ${totalCount} module${
              totalCount === 1 ? "" : "s"
            }${
              totalLessons !== undefined ? ` · ${totalLessons} lessons` : ""
            }`}
          />
        </div>
      ) : null}
    </section>
  );
}
