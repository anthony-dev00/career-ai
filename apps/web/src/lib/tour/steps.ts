import type { TourStep } from "@/components/tour/tour-types";

export const TOUR_STEPS: TourStep[] = [
  // UI highlight steps
  {
    element: '[data-tour="sidebar"]',
    popover: {
      title: "Your Navigation",
      description:
        "Access all your career tools here: simulations, speech coach, resume builder, and more.",
      side: "right",
      align: "start",
    },
  },
  {
    element: '[data-tour="header"]',
    popover: {
      title: "Your Progress",
      description:
        "Track your career readiness score, daily streak, and weekly activity at a glance.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="cta-start-journey"]',
    popover: {
      title: "Start Your Journey",
      description:
        "Click here to begin your first career exploration step.",
      side: "top",
      align: "center",
    },
  },
  // 6-step informational flow
  {
    popover: {
      title: "Step 1: Choose Your Career",
      description:
        "Explore career paths that match your interests and strengths. Your journey starts here.",
      side: "top",
      align: "center",
    },
  },
  {
    popover: {
      title: "Step 2: AI Interview",
      description:
        "Prepare for interviews with AI-generated questions and scoring. Ace your next opportunity.",
      side: "top",
      align: "center",
    },
  },
  {
    popover: {
      title: "Step 3: Speech Coach",
      description:
        "Practice communication skills with real-time AI coaching. Speak with confidence.",
      side: "top",
      align: "center",
    },
  },
  {
    popover: {
      title: "Step 4: Work Simulation",
      description:
        "Experience a day in your chosen career through an interactive simulation. Learn by doing.",
      side: "top",
      align: "center",
    },
  },
  {
    popover: {
      title: "Step 5: Resume Review",
      description:
        "Upload an existing resume and get AI-powered feedback. Stand out to employers.",
      side: "top",
      align: "center",
    },
  },
  {
    popover: {
      title: "Step 6: Resume Builder",
      description:
        "Build a resume from scratch with AI-guided prompts and export when you're done.",
      side: "top",
      align: "center",
    },
  },
];
