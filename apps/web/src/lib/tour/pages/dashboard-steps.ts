import type { TourStep } from "@/components/tour/tour-types";

/**
 * Step 1 of the multi-page tour. Highlights the dashboard chrome that
 * students will return to between activities. The `data-tour` selectors
 * referenced here must exist on the rendered student dashboard:
 *   - `[data-tour="sidebar"]`            — LMS navigation panel
 *   - `[data-tour="header"]`             — greeting & action buttons
 *   - `[data-tour="metric-cards"]`       — 4-card metrics row
 *   - `[data-tour="cta-start-journey"]`  — "Start AI session" CTA
 */
export const DASHBOARD_TOUR_STEPS: TourStep[] = [
  {
    element: '[data-tour="sidebar"]',
    popover: {
      title: "Your Navigation",
      description:
        "Use this sidebar as your map. Start with your pathway when you need direction, then jump into simulations, resume review, speech practice, or interview prep when you are ready to build a specific skill.",
      action: "Use it when you know which skill you want to practice next.",
      outcome: "You can always get back to the right tool without returning to the dashboard first.",
      side: "right",
      align: "start",
    },
  },
  {
    element: '[data-tour="header"]',
    popover: {
      title: "Your Dashboard",
      description:
        "This is your home base between practice sessions. Check the greeting and recommended actions first; they point you toward the next useful activity instead of making you guess where to continue.",
      action: "Start each visit by scanning the recommended action here.",
      outcome: "The dashboard keeps your work focused on the next career-readiness step.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="metric-cards"]',
    popover: {
      title: "Your Progress at a Glance",
      description:
        "These cards summarize the signals that matter most: upcoming work, resume strength, interview performance, and pathway progress. After each session, come back here to see what improved and what still needs attention.",
      action: "Compare these cards before and after a practice session.",
      outcome: "You will see which parts of your preparation are improving and which need another run.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="cta-start-journey"]',
    popover: {
      title: "Start Your Next Session",
      description:
        "When you only have a few minutes, this is the fastest way back into practice. It opens the next recommended activity so your work stays connected to your goals and recent results.",
      action: "Use this button when you want ThorneAI to choose the next best practice activity.",
      outcome: "You avoid decision fatigue and keep moving through the pathway.",
      side: "top",
      align: "center",
    },
  },
];

export const DASHBOARD_TOUR_META = {
  page: "/dashboard",
  stepIndex: 1,
  title: "Dashboard Overview",
} as const;
