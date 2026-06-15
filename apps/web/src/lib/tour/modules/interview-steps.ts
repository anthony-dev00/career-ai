import { ModuleTourStep } from "./types";
import { registerModuleTour } from "./module-registry";

export const INTERVIEW_TOUR_STEPS: ModuleTourStep[] = [
  {
    // Step 1: Welcome - anchored to interview page header
    route: "/interview/new",
    element: '[data-tour="interview-header"]',
    popover: {
      title: "Welcome to AI Interview",
      description:
        "AI Interview is a mock interview practice space with adaptive AI feedback. " +
        "Practice interviewing for your chosen career so you walk into the real thing prepared and confident — " +
        "the AI listens to your answers, adapts the difficulty, and gives you per-question scoring. " +
        "Here you'll set up an interview, run it end-to-end, and review your transcript with AI feedback to track your progress.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 2: New Interview button
    route: "/interview/new",
    element: '[data-tour="interview-new"]',
    popover: {
      title: "Start a New Interview",
      description: "Click here to begin a new AI-powered mock interview session. Choose from different interview types and difficulty levels.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 3: Interview History
    route: "/interview/history",
    element: '[data-tour="interview-history"]',
    popover: {
      title: "Your Interview History",
      description: "Review all your past interviews, scores, and feedback. Track your progress over time.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 4: Overview/Stats
    route: "/interview/overview",
    element: '[data-tour="interview-overview"]',
    popover: {
      title: "Performance Overview",
      description: "See your overall performance metrics, strengths, and areas for improvement across all interviews.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 5: Completion
    route: "/interview/overview",
    popover: {
      title: "You're Ready!",
      description: "You're all set to start practicing. Remember, consistent practice is the key to interview success. Good luck!",
      side: "bottom",
      align: "center",
    },
  },
];

registerModuleTour({
  moduleId: "interview",
  steps: INTERVIEW_TOUR_STEPS,
  route: "/interview",
});
