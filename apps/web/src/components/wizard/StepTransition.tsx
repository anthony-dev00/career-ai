"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

type Props = {
  /**
   * A unique key per step. When this changes, the children animate out and
   * the new children animate in. Typically `currentStep` from the parent.
   */
  stepKey: string | number;
  children: ReactNode;
  className?: string;
};

/**
 * AnimatePresence wrapper for swapping wizard step content with a subtle
 * horizontal-slide + fade transition. Honors `prefers-reduced-motion` by
 * collapsing to an instant fade.
 */
export function StepTransition({ stepKey, children, className }: Props) {
  const reduceMotion = useReducedMotion();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={stepKey}
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
        animate={reduceMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
        transition={reduceMotion ? { duration: 0 } : { duration: 0.22, ease: "easeOut" }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
