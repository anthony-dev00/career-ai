/**
 * Class-home design tokens. After THO-352's "drop visual chrome" pass we
 * no longer rotate accent colors per module, and the hero gradient
 * identity strip was removed. The only token still in use is the
 * subtle gradient background on the hero's next-action panel.
 *
 * Keep this file as a single export so future surfaces have one place
 * to grab brand-relevant gradient backgrounds — but the old accent
 * palette + ordering helpers have been removed to keep the surface
 * area honest.
 */

/** Subtle background gradient for the next-action panel inside the hero. */
export const NEXT_ACTION_BG =
  "linear-gradient(135deg, #F8F9FB 0%, #EEF2F8 100%)";
