import type { TourStep } from "@/components/tour/tour-types";

/**
 * Step 6 of the multi-page tour. Mounted on `/interview/new` (the bare
 * `/interview` route redirects there). The interview flow is a wizard;
 * the start CTA appears on the final step, so the second highlight
 * targets the wizard's main panel rather than a button that may not
 * yet be in the DOM.
 */
export const INTERVIEW_TOUR_STEPS: TourStep[] = [
  {
    element: '[data-tour="interview-header"]',
    popover: {
      title: "AI Interview",
      description:
        "Use AI Interview to rehearse before the real conversation. The coach asks role-aware questions, scores your answers, and helps you see whether your examples are specific, relevant, and confident enough.",
      action: "Choose the target role and difficulty closest to the interview you want to prepare for.",
      outcome: "You get practice that feels closer to the real interview than a generic question list.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="interview-start"]',
    popover: {
      title: "Get Set Up",
      description:
        "Step through camera, microphone, role, and difficulty setup before you begin. Treat the session like a real interview: answer out loud, then use the transcript and scores to decide what to practice next.",
      action: "Complete the setup, then answer out loud rather than silently drafting responses.",
      outcome: "The transcript and score make your next practice target obvious.",
      side: "top",
      align: "center",
    },
  },
];

export const INTERVIEW_TOUR_META = {
  page: "/interview/new",
  stepIndex: 3,
  title: "AI Interview",
} as const;
