import type { TourStep } from "@/components/tour/tour-types";

/**
 * Step 7 of the multi-page tour. Mounted on `/cv-builder` (the bare route
 * redirects to `/cv-builder/new`).
 */
export const CV_BUILDER_PAGE_TOUR_STEPS: TourStep[] = [
  {
    element: '[data-tour="cv-builder-header"]',
    popover: {
      title: "Resume Builder",
      description:
        "Resume Builder lets you craft a resume from scratch — no upload required. Start with a blank canvas, fill in each section with AI-guided prompts for stronger action verbs and quantified achievements, and export when you're done.",
      action: "Start a new draft to see how the builder guides you through each section.",
      outcome: "You walk away with a complete, tailored resume without staring at a blank page.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="cv-builder-canvas"]',
    popover: {
      title: "Your Workspace",
      description:
        "Each section — Contact, Summary, Experience, Education, Skills — has its own panel with AI suggestions for stronger action verbs and quantified achievements.",
      action: "Fill in your strongest section first to build momentum.",
      outcome: "The AI helps you turn vague bullets into specific, measurable accomplishments.",
      side: "top",
      align: "start",
    },
  },
];

export const CV_BUILDER_TOUR_META = {
  page: "/cv-builder/new",
  stepIndex: 7,
  title: "Resume Builder",
} as const;
