import type { TourStep } from "@/components/tour/tour-types";

/**
 * Step 3 of the multi-page tour. Mounted on `/simulations/new` (the bare
 * `/simulations` route redirects there).
 */
export const SIMULATIONS_TOUR_STEPS: TourStep[] = [
  {
    element: '[data-tour="simulations-header"]',
    popover: {
      title: "Work Simulations",
      description:
        "Use simulations to test a career before committing to it. You will handle realistic workplace moments, make decisions, and get feedback on how your choices map to the skills the role expects.",
      action: "Choose a role you are curious about, even if you are not sure yet.",
      outcome: "You learn what the work feels like before making a bigger commitment.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="simulation-list"]',
    popover: {
      title: "Pick a Cluster to Begin",
      description:
        "Choose a career area, then a role you want to understand better. The simulation turns that selection into practical tasks, so you can learn whether the work feels energizing, difficult, or worth more practice.",
      action: "Use the cluster list to narrow from broad career area to specific role.",
      outcome: "The simulation can generate workplace scenarios that match your actual interest.",
      side: "bottom",
      align: "start",
    },
  },
];

export const SIMULATIONS_TOUR_META = {
  page: "/simulations/new",
  stepIndex: 5,
  title: "Work Simulation",
} as const;
