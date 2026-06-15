import type { TourStep } from "@/components/tour/tour-types";

/**
 * Step 4 of the multi-page tour. Mounted on `/cv/new` (the bare `/cv`
 * route redirects there). The CV builder is a wizard, so the highlights
 * point at the wizard's header and main panel.
 */
export const CV_TOUR_STEPS: TourStep[] = [
  {
    element: '[data-tour="cv-header"]',
    popover: {
      title: "Resume Review",
      description:
        "Bring an existing resume here when you want a clearer path to interviews. The review checks structure, keywords, impact, and section completeness so you know which edits will make the biggest difference.",
      action: "Upload the resume you would actually send to an employer.",
      outcome: "You get targeted feedback on the version that matters, not a generic example.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="cv-templates"]',
    popover: {
      title: "Upload or Start Fresh",
      description:
        "Upload a current resume for targeted feedback, or start from a template if you need a cleaner foundation. Either way, use the AI notes to tighten bullets, show measurable results, and align the resume to your target role.",
      action: "Start with upload if you have a draft, or choose a template if you need structure.",
      outcome: "You leave with clearer bullets, better targeting, and a resume that is easier to scan.",
      side: "top",
      align: "center",
    },
  },
];

export const CV_TOUR_META = {
  page: "/cv/new",
  stepIndex: 6,
  title: "Review Your Resume",
} as const;
