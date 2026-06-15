import type { TourStep } from "@/components/tour/tour-types";

/**
 * Step 2 of the multi-page tour. Mounted on `/curriculum/browse` because
 * the bare `/curriculum` route immediately redirects there — `usePathname`
 * never observes the redirect-only path.
 */
export const CURRICULUM_TOUR_STEPS: TourStep[] = [
  {
    element: '[data-tour="curriculum-header"]',
    popover: {
      title: "Career Explorer",
      description:
        "Start here when you are still deciding what direction fits. Browse career-focused classes, compare paths, and use your choices to shape the simulations, resume feedback, and coaching prompts you see later.",
      action: "Pick the class or career direction that best matches what you want to explore right now.",
      outcome: "Your learning path gives the rest of the platform better context for practice.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="curriculum-cards"]',
    popover: {
      title: "Your Classes",
      description:
        "Each card opens a class with lessons and progress tracking. Pick the path closest to your current goal, then return here when you want to explore another option or see how far you have moved through a class.",
      action: "Open a class card to see lessons, requirements, and progress.",
      outcome: "You get a concrete path instead of a blank list of career tools.",
      side: "top",
      align: "center",
    },
  },
];

export const CURRICULUM_TOUR_META = {
  page: "/curriculum/browse",
  stepIndex: 2,
  title: "Choose Your Career",
} as const;
