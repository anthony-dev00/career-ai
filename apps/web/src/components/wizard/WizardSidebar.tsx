"use client";

import { Check } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { wizardTokens } from "./tokens";

type Step = {
  label: string;
};

type Props = {
  steps: readonly Step[];
  currentIndex: number;
  title?: string;
};

export function WizardSidebar({ steps, currentIndex, title = "Steps" }: Props) {
  const reduceMotion = useReducedMotion();

  return (
    <div
      className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} p-1`}
    >
      <div
        className={`border-b border-neutral-200 px-5 pb-2 pt-3 text-[11px] font-bold uppercase tracking-[0.06em] ${wizardTokens.textSecondary}`}
      >
        {title}
      </div>
      {steps.map((s, i) => {
        const status = i < currentIndex ? "done" : i === currentIndex ? "active" : "upcoming";
        return (
          <div
            key={i}
            className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-[12px] ${
              status === "active"
                ? `bg-blue-50 font-bold ${wizardTokens.blueAccent}`
                : status === "done"
                  ? wizardTokens.textPrimary
                  : wizardTokens.textSecondary
            }`}
          >
            <span
              className={`flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                status === "done"
                  ? wizardTokens.stepBadgeDone
                  : status === "active"
                    ? wizardTokens.stepBadgeActive
                    : wizardTokens.stepBadgeIdle
              }`}
            >
              {status === "done" ? (
                <motion.span
                  initial={reduceMotion ? false : { scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={reduceMotion ? { duration: 0 } : { duration: 0.2 }}
                  className="flex items-center justify-center"
                >
                  <Check className="h-3 w-3" />
                </motion.span>
              ) : (
                i + 1
              )}
            </span>
            <span className="flex-1">{s.label}</span>
            {status === "done" && (
              <span
                className={`text-[11px] font-bold uppercase tracking-[0.04em] ${wizardTokens.goldAccent}`}
              >
                Done
              </span>
            )}
            {status === "active" && (
              <motion.span
                animate={
                  reduceMotion
                    ? undefined
                    : { opacity: [0.6, 1, 0.6] }
                }
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { duration: 2, repeat: Infinity, ease: "easeInOut" }
                }
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.04em] ${wizardTokens.goldBgSoft} ${wizardTokens.textPrimary}`}
              >
                Now
              </motion.span>
            )}
          </div>
        );
      })}
    </div>
  );
}
