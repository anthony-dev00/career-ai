"use client";

/**
 * Zone — staggered mount-reveal wrapper.
 *
 * Wrap each top-level zone in CVScoutReport with `<Zone index={i}>` and the
 * page enters with a cascading fade-up. After the initial mount the wrapper
 * is invisible; it does not interfere with hover, scroll, or sticky
 * positioning.
 *
 * Honors `prefers-reduced-motion` via framer-motion's hook — falls through
 * to a no-op render.
 */

import { motion, useReducedMotion } from "framer-motion";

const STEP_MS = 70;
const BASE_MS = 40;
const MAX_DELAY_MS = 720;

export function Zone({
  index,
  children,
}: {
  index: number;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  if (reduce) return <>{children}</>;
  const delay = Math.min(MAX_DELAY_MS, BASE_MS + index * STEP_MS) / 1000;
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1], delay }}
    >
      {children}
    </motion.div>
  );
}
