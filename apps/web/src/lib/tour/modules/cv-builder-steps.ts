import { ModuleTourStep } from "./types";
import { registerModuleTour } from "./module-registry";

/**
 * Module tour for the from-scratch Resume Builder (THO-308). Distinct from
 * the `/cv` "Resume Review" module tour, which walks users through
 * uploading and analysing an existing CV. This tour spans both tabs of the
 * builder — `/cv-builder/new` and `/cv-builder/history` — so it can show
 * how saved drafts surface alongside the empty-canvas flow.
 */
export const CV_BUILDER_TOUR_STEPS: ModuleTourStep[] = [
  {
    // Step 1: Welcome — header on the new-session page
    route: "/cv-builder/new",
    element: '[data-tour="cv-builder-header"]',
    popover: {
      title: "Welcome to Resume Builder",
      description:
        "Resume Builder lets you craft a resume from scratch — no upload required. " +
        "If you already have a resume and want AI feedback on it, head to Resume Review instead. " +
        "Here you'll start with a blank canvas, fill in each section with AI-guided prompts, and export when you're done.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 2: Tabs — anchored to the New / History switcher
    route: "/cv-builder/new",
    element: '[data-tour="cv-builder-tabs"]',
    popover: {
      title: "New & History",
      description:
        "Switch between starting a fresh draft and revisiting saved ones. " +
        "Every draft you start is stored locally so you can pick up where you left off — no signing back in or re-uploading.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 3: Canvas — anchored to the workspace shell
    route: "/cv-builder/new",
    element: '[data-tour="cv-builder-canvas"]',
    popover: {
      title: "Build Your Resume Here",
      description:
        "Each section — Contact, Summary, Experience, Education, Skills — has its own panel with AI suggestions for stronger action verbs, quantified achievements, and tailoring tips. " +
        "Recruiters scan resumes in an 'F' pattern, so lead with your strongest sections.",
      side: "top",
      align: "start",
    },
  },
  {
    // Step 4: Switch to history — header on the history page
    route: "/cv-builder/history",
    element: '[data-tour="cv-builder-header"]',
    popover: {
      title: "Track Every Draft",
      description:
        "Your in-progress drafts appear under the History tab. " +
        "Each entry shows when you started it, how complete it is, and a one-click resume so you can keep iterating without losing your earlier work.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 5: History list — anchored to the saved drafts list
    route: "/cv-builder/history",
    element: '[data-tour="cv-builder-history-list"]',
    popover: {
      title: "Resume an Earlier Draft",
      description:
        "Pick any saved draft to jump straight back into the builder with everything you wrote still in place. " +
        "Drafts you no longer need can be removed from here too — your history stays focused on the resumes you actually care about.",
      side: "top",
      align: "start",
    },
  },
  {
    // Step 6: Wrap-up — centred popover back on the new-session page
    route: "/cv-builder/new",
    popover: {
      title: "You're Ready to Build",
      description:
        "Tailor each draft to the role you're applying for, quantify achievements with numbers, use strong action verbs, and keep formatting consistent. " +
        "Your career story deserves to shine — let's make it happen.",
      side: "bottom",
      align: "center",
    },
  },
];

registerModuleTour({
  moduleId: "cv-builder",
  steps: CV_BUILDER_TOUR_STEPS,
  route: "/cv-builder",
});
