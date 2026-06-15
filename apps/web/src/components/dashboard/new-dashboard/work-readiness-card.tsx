"use client";

import { motion, useReducedMotion } from "framer-motion";

import type {
  ReadinessAccent,
  WorkReadinessInfo,
} from "@/lib/dashboard/new-dashboard-types";
import { wizardTokens } from "@/components/wizard/tokens";

interface WorkReadinessCardProps {
  readiness: WorkReadinessInfo;
}

const BAR_GRADIENT: Record<ReadinessAccent, string> = {
  teal: "linear-gradient(90deg, var(--color-teal-600) 0%, var(--color-cyan-400) 100%)",
  violet: "linear-gradient(90deg, var(--color-violet-600) 0%, var(--color-violet-400) 100%)",
  blue: "linear-gradient(90deg, var(--color-blue-700) 0%, var(--color-blue-primary) 100%)",
  amber: "linear-gradient(90deg, var(--color-amber-500) 0%, var(--color-amber-300) 100%)",
};

const PCT_TEXT: Record<ReadinessAccent, string> = {
  teal: "text-teal-600",
  violet: "text-violet-600",
  blue: "text-blue-700",
  amber: "text-amber-700",
};

const HEADER_BADGE: Record<string, string> = {
  Ready: "bg-emerald-50 text-emerald-700",
  "On Track": "bg-blue-50 text-blue-700",
  "In Progress": "bg-blue-50 text-blue-700",
  "Not Started": "bg-amber-50 text-amber-700",
};

export function WorkReadinessCard({ readiness }: WorkReadinessCardProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const headerBadge =
    HEADER_BADGE[readiness.statusLabel] ?? HEADER_BADGE["In Progress"];

  return (
    <section
      aria-label="Work readiness"
      className={`flex flex-col ${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} px-5 py-4`}
    >
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 className={`text-[14px] font-bold ${wizardTokens.textPrimary}`}>
            Work readiness
          </h3>
          <span
            className={`text-[11px] ${wizardTokens.textHint}`}
            aria-hidden="true"
          >
            · {readiness.items.length} areas
          </span>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] ${headerBadge}`}
        >
          {readiness.statusLabel}
        </span>
      </header>

      <ul className="mt-4 flex flex-col gap-3.5">
        {readiness.items.map((item, i) => {
          const locked = item.pct === null;
          const width = item.pct ?? 0;
          return (
            <li key={`${item.label}-${i}`} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`truncate text-[13px] font-bold ${wizardTokens.textPrimary}`}
                >
                  {item.label}
                </span>
                <span
                  className={`shrink-0 text-[12px] font-bold ${
                    locked
                      ? `italic ${wizardTokens.textHint}`
                      : PCT_TEXT[item.accent]
                  }`}
                >
                  {locked ? "Locked" : `${item.pct}%`}
                </span>
              </div>
              <div
                className="h-1.5 overflow-hidden rounded-full bg-neutral-100"
                aria-hidden="true"
              >
                <motion.span
                  className="block h-full rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${width}%` }}
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { duration: 0.7, delay: 0.05 * i, ease: "easeOut" }
                  }
                  style={{ backgroundImage: BAR_GRADIENT[item.accent] }}
                />
              </div>
              <span className={`text-[11px] ${wizardTokens.textHint}`}>
                {item.meta}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
