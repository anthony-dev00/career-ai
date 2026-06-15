import type { TourStep } from "@/components/tour/tour-types";

/**
 * Step 5 of the multi-page tour. Mounted on `/speech/coach` (the bare
 * `/speech` route redirects there). Highlights the coach setup wizard's
 * header and the camera/microphone setup area where the student starts.
 */
export const SPEECH_TOUR_STEPS: TourStep[] = [
  {
    element: '[data-tour="speech-header"]',
    popover: {
      title: "Speech Coach",
      description:
        "Speech Coach helps you practice the communication skills that show up in interviews, presentations, and workplace conversations. Sessions focus on clarity, pacing, filler words, tone, and body language.",
      action: "Use this before interviews, presentations, or any moment where speaking clearly matters.",
      outcome: "You get feedback on habits that are hard to notice while you are talking.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="speech-recorder"]',
    popover: {
      title: "Set Up & Record",
      description:
        "Enable your camera and microphone, choose the practice context, then record a short guided exercise. Afterward, review the feedback and pick one speaking habit to improve in your next run.",
      action: "Record a short session instead of waiting until you feel fully ready.",
      outcome: "The first recording gives you a baseline, then each repeat shows what changed.",
      side: "top",
      align: "center",
    },
  },
];

export const SPEECH_TOUR_META = {
  page: "/speech/coach",
  stepIndex: 4,
  title: "Speech Coach",
} as const;
