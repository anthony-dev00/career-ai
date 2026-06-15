"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

import type {
  PathwayAccent,
  PathwayInfo,
  PathwayStep,
} from "@/lib/dashboard/new-dashboard-types";
import { wizardTokens } from "@/components/wizard/tokens";

interface PathwayCardProps {
  pathway: PathwayInfo;
}

interface AccentTheme {
  circleDone: string;
  circleCurrent: string;
  circleUpcoming: string;
  dotPulse: string;
  labelDone: string;
  labelCurrent: string;
  connectorDone: string;
}

const ACCENT_THEMES: Record<PathwayAccent, AccentTheme> = {
  green: {
    circleDone: "bg-emerald-500 border-emerald-500 text-white",
    circleCurrent: "bg-white border-emerald-400 ring-2 ring-emerald-200",
    circleUpcoming: "bg-white border-neutral-300 text-neutral-400",
    dotPulse: "bg-emerald-500",
    labelDone: "text-emerald-700",
    labelCurrent: "text-emerald-600",
    connectorDone: "bg-emerald-400",
  },
  violet: {
    circleDone: "bg-violet-500 border-violet-500 text-white",
    circleCurrent: "bg-white border-violet-400 ring-2 ring-violet-200",
    circleUpcoming: "bg-white border-neutral-300 text-neutral-400",
    dotPulse: "bg-violet-500",
    labelDone: "text-violet-700",
    labelCurrent: "text-violet-600",
    connectorDone: "bg-violet-400",
  },
  blue: {
    circleDone: "bg-blue-600 border-blue-600 text-white",
    circleCurrent: "bg-white border-blue-400 ring-2 ring-blue-200",
    circleUpcoming: "bg-white border-neutral-300 text-neutral-400",
    dotPulse: "bg-blue-600",
    labelDone: "text-blue-700",
    labelCurrent: "text-blue-600",
    connectorDone: "bg-blue-400",
  },
  pink: {
    circleDone: "bg-pink-500 border-pink-500 text-white",
    circleCurrent: "bg-white border-pink-400 ring-2 ring-pink-200",
    circleUpcoming: "bg-white border-neutral-300 text-neutral-400",
    dotPulse: "bg-pink-500",
    labelDone: "text-pink-700",
    labelCurrent: "text-pink-600",
    connectorDone: "bg-pink-400",
  },
  teal: {
    circleDone: "bg-teal-500 border-teal-500 text-white",
    circleCurrent: "bg-white border-teal-400 ring-2 ring-teal-200",
    circleUpcoming: "bg-white border-neutral-300 text-neutral-400",
    dotPulse: "bg-teal-500",
    labelDone: "text-teal-700",
    labelCurrent: "text-teal-600",
    connectorDone: "bg-teal-400",
  },
  amber: {
    circleDone: "bg-amber-500 border-amber-500 text-white",
    circleCurrent: "bg-white border-amber-400 ring-2 ring-amber-200",
    circleUpcoming: "bg-white border-neutral-300 text-neutral-400",
    dotPulse: "bg-amber-500",
    labelDone: "text-amber-700",
    labelCurrent: "text-amber-600",
    connectorDone: "bg-amber-400",
  },
};

function StepNode({
  step,
  reduceMotion,
}: {
  step: PathwayStep;
  reduceMotion: boolean;
}) {
  const theme = ACCENT_THEMES[step.accent];
  const isDone = step.status === "done";
  const isCurrent = step.status === "current";

  // Self-paced platform — upcoming steps aren't "locked" (no gate),
  // they're just next on the roadmap. Status drives circle + label
  // colours from the per-accent theme; the visual rendering itself is
  // the simpler horizontal stepper introduced on the incoming branch.
  const circleClass = isDone
    ? theme.circleDone
    : isCurrent
      ? theme.circleCurrent
      : theme.circleUpcoming;

  const labelClass = isDone
    ? theme.labelDone
    : isCurrent
      ? theme.labelCurrent
      : "text-neutral-400";

  return (
    <motion.div
      className="flex min-w-0 flex-1 flex-col items-center gap-2"
      initial={reduceMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.05 * step.index, ease: "easeOut" }}
    >
      <Link
        href={step.href}
        aria-current={isCurrent ? "step" : undefined}
        aria-label={`Step ${step.index}: ${step.label} (${step.status})`}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-[12px] font-bold transition-all duration-200 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 ${circleClass}`}
      >
        {isDone ? (
          <Check className="h-4 w-4" strokeWidth={3} />
        ) : isCurrent ? (
          <span
            className={`h-2.5 w-2.5 rounded-full ${theme.dotPulse} ${
              reduceMotion ? "" : "animate-pulse"
            }`}
          />
        ) : (
          <span>{step.index}</span>
        )}
      </Link>

      <span
        className={`w-full text-center text-[10px] font-semibold leading-tight ${labelClass}`}
        style={{ wordBreak: "break-word" }}
      >
        {step.label}
      </span>
    </motion.div>
  );
}

export function PathwayCard({ pathway }: PathwayCardProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const steps = pathway.steps.slice(0, 6);
  const completed = pathway.completedCount === pathway.totalCount;
  const currentLabel =
    steps[pathway.currentIndex - 1]?.label ?? steps[steps.length - 1].label;

  return (
    <section
      aria-label="Career readiness pathway"
      data-tour="cta-start-journey"
      className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} px-5 py-5 md:px-6`}
    >
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-blue-700">
            Career readiness pathway
          </p>
          <h2
            className={`mt-1 text-[18px] font-bold leading-tight ${wizardTokens.textPrimary}`}
          >
            {completed
              ? "All steps complete — great work"
              : `Step ${pathway.currentIndex} of ${pathway.totalCount} · ${currentLabel}`}
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <span className={`text-[13px] font-bold ${wizardTokens.textPrimary}`}>
            {pathway.pct}%
          </span>
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-neutral-200">
            <motion.div
              className="h-full rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${pathway.pct}%` }}
              transition={
                reduceMotion ? { duration: 0 } : { duration: 0.7, ease: "easeOut" }
              }
              style={{
                backgroundImage:
                  "linear-gradient(90deg, var(--color-blue-700) 0%, var(--color-violet-600) 100%)",
              }}
            />
          </div>
        </div>
      </div>

      {/* Horizontal stepper */}
      <div className="mt-5 flex items-start" role="list" aria-label="Pathway steps">
        {steps.map((step, i) => (
          <div key={step.key} className="flex min-w-0 flex-1 items-start" role="listitem">
            <StepNode step={step} reduceMotion={reduceMotion} />
            {/* Connector line between steps */}
            {i < steps.length - 1 && (
              <div className="mt-4 h-0.5 flex-1 shrink-0 self-start rounded-full bg-neutral-200">
                {step.status === "done" && (
                  <div
                    className={`h-full w-full rounded-full ${ACCENT_THEMES[step.accent].connectorDone}`}
                  />
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
