import { ModuleTourStep } from "./types";
import { registerModuleTour } from "./module-registry";

export const CV_TOUR_STEPS: ModuleTourStep[] = [
  {
    // Step 1: Welcome — anchored to the CV new-session page header
    route: "/cv/new",
    element: '[data-tour="cv-header"]',
    popover: {
      title: "Welcome to Resume Review",
      description:
        "Resume Review lets you upload an existing resume and receive AI feedback on what's holding it back. " +
        "A strong resume is what gets you interviews — this tool helps you produce one that's targeted to your career and free of the common pitfalls that filter candidates out. " +
        "Here you'll upload your resume, see ATS scores and section-by-section critique, and pick up tailored feedback before exporting. " +
        "If you'd rather build a resume from scratch, head to Resume Builder instead.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 2: Templates — anchored to the template preview page
    route: "/cv/templates",
    element: '[data-tour="cv-templates"]',
    popover: {
      title: "Choosing the Right Template for Your Career",
      description:
        "Different industries value different layouts. Technical roles often prefer clean, scannable designs, while creative fields allow more visual expression. Browse our professionally designed templates — each one is ATS-friendly and optimised for readability. Pick a template that aligns with your target industry's expectations.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 3: Builder & Sections overview — on the new-session page (static)
    route: "/cv/new",
    element: '[data-tour="cv-header"]',
    popover: {
      title: "Building Your Resume with AI Assistance",
      description:
        "Once you start a session, the builder transforms your uploaded resume into a structured, editable format. " +
        "AI suggestions appear as you work — helping you rephrase bullet points with stronger action verbs, quantify achievements, and tailor content to your target role. " +
        "The section navigator shows completion rings for each part: Contact, Summary, Experience, Education, Skills, and more. " +
        "Recruiters scan resumes in an 'F' pattern, so lead with your strongest sections.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 4: History — anchored to the history page header
    route: "/cv/history",
    element: '[data-tour="cv-history"]',
    popover: {
      title: "Your Resume History & Versions",
      description:
        "Every analysis and edit is saved automatically. Your history lets you track how your resume evolves over time, compare scores across versions, and revert to earlier drafts. " +
        "After analysis, you'll receive detailed AI feedback on ATS compatibility, keyword matching, action-verb usage, and section completeness — giving you concrete next steps for improvement.",
      side: "bottom",
      align: "start",
    },
  },
  {
    // Step 5: Completion — centred popover on the overview page
    route: "/cv/overview",
    popover: {
      title: "You're Ready to Build a Standout Resume!",
      description:
        "You now have everything you need to create a compelling resume. Remember the golden rules: tailor for each application, quantify achievements with numbers, use strong action verbs, and keep formatting consistent. Your career story deserves to shine — let's make it happen.",
      side: "bottom",
      align: "center",
    },
  },
];

registerModuleTour({
  moduleId: "cv",
  steps: CV_TOUR_STEPS,
  route: "/cv",
});
