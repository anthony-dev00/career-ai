"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Mic, Gauge, TrendingUp } from "lucide-react";
import { wizardTokens } from "@/components/wizard/tokens";

const WELCOME_BULLETS = [
  {
    icon: Mic,
    label: "Filler-word detection",
    description: "Catch ums, ahs, and repeated words in real time.",
  },
  {
    icon: Gauge,
    label: "Pace tracking",
    description: "Know if you're speaking too fast or too slow.",
  },
  {
    icon: TrendingUp,
    label: "Confidence feedback",
    description: "Get actionable tips after each session.",
  },
] as const;

export function Step3Welcome() {
  const reduceMotion = useReducedMotion();

  return (
    <div
      className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} p-6`}
    >
      <h3 className={`mb-4 text-[18px] font-bold leading-tight ${wizardTokens.textPrimary}`}>
        Practice your speaking with live coaching.
      </h3>

      <ul className="space-y-4">
        {WELCOME_BULLETS.map((bullet, i) => {
          const Icon = bullet.icon;
          return (
            <motion.li
              key={bullet.label}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { delay: i * 0.12, duration: 0.3, ease: "easeOut" }
              }
              className="flex items-start gap-3"
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 ${wizardTokens.blueAccent}`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <div>
                <p className={`text-[14px] font-semibold ${wizardTokens.textPrimary}`}>
                  {bullet.label}
                </p>
                <p className={`text-[13px] ${wizardTokens.textSecondary}`}>
                  {bullet.description}
                </p>
              </div>
            </motion.li>
          );
        })}
      </ul>

      <div className={`mt-6 border-t border-neutral-200 pt-4`}>
        <p className={`text-[13px] leading-relaxed ${wizardTokens.textSecondary}`}>
          Pick a role next. We&apos;ll generate an optional warmup script you can
          read during the session.
        </p>
      </div>
    </div>
  );
}
