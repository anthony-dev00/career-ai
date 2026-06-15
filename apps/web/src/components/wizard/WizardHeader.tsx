"use client";

import { motion, useReducedMotion } from "framer-motion";
import { wizardTokens } from "./tokens";

type Props = {
  stepNum: number;
  totalSteps: number;
  label?: string;
  title: string;
  description?: string;
};

export function WizardHeader({ stepNum, totalSteps, label, title, description }: Props) {
  const pct = Math.round((stepNum / totalSteps) * 100);
  const reduceMotion = useReducedMotion();

  return (
    <div className="mb-3" aria-live="polite">
      <div className="flex items-start gap-2">
        <div className="mt-1 h-6 w-1.5 shrink-0 rounded-full bg-blue-700" aria-hidden />
        <div className="min-w-0 flex-1">
          <div
            className={`mb-1 text-[10px] font-bold uppercase tracking-[0.06em] ${wizardTokens.blueAccent}`}
          >
            {label || `Step ${stepNum} of ${totalSteps}`}
          </div>
          <h2
            className={`mb-0.5 text-[18px] font-bold leading-tight ${wizardTokens.textPrimary}`}
          >
            {title}
          </h2>
          {description && (
            <p className={`mb-2 text-[13px] ${wizardTokens.textSecondary}`}>{description}</p>
          )}
        </div>
      </div>
      <div className="h-0.5 overflow-hidden rounded-full bg-neutral-200">
        <motion.div
          className="h-full rounded-full bg-(--color-blue-primary)"
          initial={false}
          animate={{ width: `${pct}%` }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 220, damping: 28 }
          }
        />
      </div>
      <div className={`mt-1 flex justify-between text-[11px] ${wizardTokens.textSecondary}`}>
        <span>
          <strong className={wizardTokens.textPrimary}>
            {stepNum} of {totalSteps}
          </strong>{" "}
          steps
        </span>
        <span>{pct}% complete</span>
      </div>
    </div>
  );
}
