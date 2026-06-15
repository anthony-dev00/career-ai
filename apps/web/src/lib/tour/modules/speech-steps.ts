import { ModuleTourStep } from "./types";
import { registerModuleTour } from "./module-registry";

export const SPEECH_TOUR_STEPS: ModuleTourStep[] = [
  {
    // Step 1: Welcome — anchored to the Speech Overview header
    route: "/speech/overview",
    element: '[data-tour="speech-header"]',
    popover: {
      title: "Welcome to Speech Coach",
      description:
        "Speech Coach is a real-time AI communication trainer. " +
        "Confident, clear speaking is the soft skill that compounds — better interviewing, presentations, and on-the-job conversations all start with deliberate practice. " +
        "Here you'll record short practice sessions, get instant feedback on pace, filler words, clarity, tone, and body language, and use the Insights view to focus next session on your weakest area.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 2: Overview dashboard — anchored to the overview container
    route: "/speech/overview",
    element: '[data-tour="speech-overview"]',
    popover: {
      title: "Your Speech Overview Dashboard",
      description:
        "The Overview dashboard is your command center for communication growth. The momentum chart shows your " +
        "practice frequency over time, while performance-area cards highlight strengths in articulation, pace control, " +
        "vocal variety, and body language. Coaching priorities suggest specific skills to focus on next, based on your " +
        "recent sessions. Use these insights to set deliberate practice goals and track your improvement journey.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 3: Insights — anchored to the insights container
    route: "/speech/overview",
    element: '[data-tour="speech-insights"]',
    popover: {
      title: "Understanding Your Feedback",
      description:
        "After each session, you receive detailed AI feedback broken into actionable categories. Articulation measures " +
        "how clearly you pronounce words and enunciate key points. Pace control tracks your speaking speed—too fast can " +
        "signal nervousness, too slow can lose engagement. Vocal variety scores your tone, pitch variation, and emphasis. " +
        "Body language analyzes posture, gestures, and eye contact through your camera. Together, these metrics create " +
        "a complete picture of your speaking readiness.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 4: History — anchored to the history list
    route: "/speech/history",
    element: '[data-tour="speech-history"]',
    popover: {
      title: "Reviewing Your Speech History",
      description:
        "The History page keeps a complete record of every speech session you have completed. Each entry shows the " +
        "target role, session date, overall score, and key metrics like pace, filler-word count, and clarity rating. " +
        "You can sort by date, score, or duration to identify trends. Revisit any session to see detailed feedback, " +
        "or compare scores across roles to understand where you excel and where to focus your next practice.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 5: Starting a session — modal step explaining the coach flow
    route: "/speech/history",
    popover: {
      title: "Starting a Practice Session",
      description:
        "When you are ready to practice, click Start New Speech Run from any speech page. You will go through a quick " +
        "setup wizard: enable your camera and microphone, choose a career cluster and target role, and optionally generate " +
        "a warmup script. The AI coach then guides you through speaking exercises tailored to your chosen role, providing " +
        "real-time feedback on articulation, pace, vocal variety, and body language. Each session builds toward stronger, " +
        "more confident communication.",
      side: "bottom",
      align: "center",
    },
  },
  {
    // Step 6: Completion — modal step on the history page
    route: "/speech/history",
    popover: {
      title: "You Are Ready to Speak with Confidence!",
      description:
        "You now know how to track your progress, interpret feedback, and start practice sessions. " +
        "Remember, great speakers are made through deliberate practice. Try different roles, challenge yourself with " +
        "tough scripts, and revisit your Overview dashboard to celebrate improvements. Every session brings you closer " +
        "to speaking with clarity, confidence, and impact. Good luck!",
      side: "bottom",
      align: "center",
    },
  },
];

registerModuleTour({
  moduleId: "speech",
  steps: SPEECH_TOUR_STEPS,
  route: "/speech",
});
