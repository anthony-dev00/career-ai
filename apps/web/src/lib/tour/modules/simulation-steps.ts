import { ModuleTourStep } from "./types";
import { registerModuleTour } from "./module-registry";

export const SIMULATION_TOUR_STEPS: ModuleTourStep[] = [
  {
    // Step 1: Welcome — anchored to the Work Simulation header on the new page
    route: "/simulations/new",
    element: '[data-tour="simulations-header"]',
    popover: {
      title: "Welcome to Career Simulations",
      description:
        "Work Simulations let you experience a day in your chosen career through guided AI scenarios. " +
        "Reading job descriptions only takes you so far — actually doing the work, even in simulation, is what tells you whether a career fits. " +
        "Here you'll pick a simulation, work through realistic on-the-job tasks with AI scoring, and use the feedback to decide what to focus on next.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 2: Starting a simulation — anchored to the role selection banner
    route: "/simulations/new",
    element: '[data-tour="simulation-list"]',
    popover: {
      title: "Starting Your First Work Simulation",
      description:
        "Begin by choosing a career cluster and job role that matches your interests or goals. " +
        "You can pick from ready-made scenarios—carefully crafted simulations with predefined contexts—or generate a custom simulation " +
        "tailored to a specific role. Ready-made simulations are great for quick practice, while custom ones let you dive deeper into " +
        "niche situations. Use the search bar to find roles quickly, or browse categories to discover new career paths.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 3: Scenes and scenarios — anchored to the category/role grid area
    route: "/simulations/new",
    element: '[data-tour="simulation-scenarios"]',
    popover: {
      title: "Understanding Scenes and Scenarios",
      description:
        "Every simulation is made up of scenes—discrete workplace moments that test different skills. " +
        "Description scenes set the context and background. Choice scenes challenge your decision-making under pressure. " +
        "Classify scenes test your ability to organize, prioritize, and categorize information. " +
        "Interaction scenes are live conversations where you speak with an AI colleague or client, scored on clarity, tone, and objective completion. " +
        "Together, these scenes create a holistic picture of your career readiness.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 4: Results and skill assessment — anchored to the overview dashboard
    route: "/simulations/overview",
    element: '[data-tour="simulation-overview"]',
    popover: {
      title: "Understanding Your Results and Skill Assessment",
      description:
        "Your Overview dashboard turns simulation performance into actionable insights. The main score trendline tracks your progress over time, " +
        "while the scene breakdown reveals strengths in specific areas like decision-making, classification, and communication. " +
        "Interaction rubrics analyze your speaking clarity, response relevance, and objective achievement during conversation scenes. " +
        "Use these insights to identify skill gaps, celebrate improvements, and focus your practice where it matters most.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 5: History — anchored to the history list
    route: "/simulations/history",
    element: '[data-tour="simulation-history"]',
    popover: {
      title: "Reviewing Your Simulation History",
      description:
        "The History page is your complete record of every simulation run. Each entry shows the role, current status—Generating, In Progress, or Completed—" +
        "and your overall score when available. You can reopen any simulation to continue unfinished scenes, or jump straight to the results page " +
        "for a detailed breakdown. Tracking your history helps you see how far you have come and ensures no practice session goes to waste.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 6: Completion — modal step on the history page
    route: "/simulations/history",
    popover: {
      title: "You Are Ready to Simulate!",
      description:
        "You now know how to start simulations, navigate scenes, and interpret your results. Remember, career readiness is built through " +
        "consistent practice and reflection. Try different roles, challenge yourself with interaction scenes, and revisit your Overview dashboard " +
        "to track growth. Every simulation is a step closer to workplace confidence. Good luck!",
      side: "bottom",
      align: "center",
    },
  },
];

registerModuleTour({
  moduleId: "simulation",
  steps: SIMULATION_TOUR_STEPS,
  route: "/simulations",
});
