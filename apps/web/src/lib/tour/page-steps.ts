import type { TourStep } from "@/components/tour/tour-types";

import {
  CURRICULUM_TOUR_META,
  CURRICULUM_TOUR_STEPS,
} from "./pages/curriculum-steps";
import { CV_BUILDER_PAGE_TOUR_STEPS, CV_BUILDER_TOUR_META } from "./pages/cv-builder-steps";
import { CV_TOUR_META, CV_TOUR_STEPS } from "./pages/cv-steps";
import {
  DASHBOARD_TOUR_META,
  DASHBOARD_TOUR_STEPS,
} from "./pages/dashboard-steps";
import {
  INTERVIEW_TOUR_META,
  INTERVIEW_TOUR_STEPS,
} from "./pages/interview-steps";
import {
  SIMULATIONS_TOUR_META,
  SIMULATIONS_TOUR_STEPS,
} from "./pages/simulations-steps";
import {
  SPEECH_TOUR_META,
  SPEECH_TOUR_STEPS,
} from "./pages/speech-steps";

export interface PageTourGroup {
  /** Next.js route path that this tour group runs on */
  page: string;
  /** 1-based step index across the multi-page tour (0 = not started) */
  stepIndex: number;
  /** Human-readable title for the page group, used in screen-reader announcements */
  title: string;
  /** Tour step configurations for this page */
  steps: TourStep[];
}

/**
 * Aggregated, ordered list of every per-page tour group. Each entry is
 * built from a `*_TOUR_META` + `*_TOUR_STEPS` pair declared in
 * `./pages/*-steps.ts`. The order here is the order of progression (step
 * 1 → step 7) and must stay aligned with `dashboardTourStep` semantics.
 *
 * Flow: Dashboard → Learning Pathway → Mock Interview → Speech Coach →
 *       Career Simulation → Resume Review → Resume Builder
 */
export const PAGE_TOUR_GROUPS: PageTourGroup[] = [
  { ...DASHBOARD_TOUR_META, steps: DASHBOARD_TOUR_STEPS },
  { ...CURRICULUM_TOUR_META, steps: CURRICULUM_TOUR_STEPS },
  { ...INTERVIEW_TOUR_META, steps: INTERVIEW_TOUR_STEPS },
  { ...SPEECH_TOUR_META, steps: SPEECH_TOUR_STEPS },
  { ...SIMULATIONS_TOUR_META, steps: SIMULATIONS_TOUR_STEPS },
  { ...CV_TOUR_META, steps: CV_TOUR_STEPS },
  { ...CV_BUILDER_TOUR_META, steps: CV_BUILDER_PAGE_TOUR_STEPS },
];

/** Returns the tour group whose `page` matches the given path, or undefined. */
export function getTourGroupByPath(path: string): PageTourGroup | undefined {
  return PAGE_TOUR_GROUPS.find((g) => g.page === path);
}

/** Returns the tour group whose `stepIndex` matches the given step number, or undefined. */
export function getTourGroupByStep(step: number): PageTourGroup | undefined {
  return PAGE_TOUR_GROUPS.find((g) => g.stepIndex === step);
}

/**
 * Total number of individual tour steps across all page groups.
 * Used for global progress indicators (e.g. "Step 5 of 15").
 */
export const TOTAL_TOUR_STEPS = PAGE_TOUR_GROUPS.reduce(
  (sum, g) => sum + g.steps.length,
  0,
);

/**
 * Returns the 1-based global step number for a given group and local step index.
 * Example: dashboard group (stepIndex=1) with local index 2 → global step 3.
 */
export function getGlobalStepNumber(
  groupStepIndex: number,
  localStepIndex: number,
): number {
  let offset = 0;
  for (const g of PAGE_TOUR_GROUPS) {
    if (g.stepIndex === groupStepIndex) {
      return offset + localStepIndex + 1;
    }
    offset += g.steps.length;
  }
  return localStepIndex + 1;
}
