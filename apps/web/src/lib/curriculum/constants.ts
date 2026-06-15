import type { CurriculumToolType } from "./types";
import type { GoalPlanTemplate } from "./types";

export const TOOL_ROUTE_MAP: Record<CurriculumToolType, string> = {
  NONE: "",
  CV_ANALYSIS: "/cv/new",
  CV_BUILDER: "/cv-builder/new",
  AI_INTERVIEW: "/interview/new",
  SPEECH_COACH: "/speech/coach",
  WORK_SIMULATION: "/simulations/new",
  ALL: "",
};

export const TOOL_RESULTS_ROUTE: Partial<Record<CurriculumToolType, string>> = {
  CV_ANALYSIS: "/cv",
  CV_BUILDER: "/cv-builder/history",
  SPEECH_COACH: "/speech",
  AI_INTERVIEW: "/interview",
  WORK_SIMULATION: "/simulations",
};

export const TOOL_DISPLAY_NAMES: Record<CurriculumToolType, string> = {
  NONE: "Content Only",
  CV_ANALYSIS: "Resume Analysis",
  CV_BUILDER: "Resume Builder",
  AI_INTERVIEW: "AI Interview",
  SPEECH_COACH: "Speech Coach",
  WORK_SIMULATION: "Work Simulation",
  ALL: "All Tools",
};

export const NOT_LAUNCHED = "NOT_LAUNCHED" as const;

export const RETURN_TO_LESSON = "Return to Lesson";

export const TOOL_SESSION_BUTTON_LABELS: Record<string, string> = {
  NOT_LAUNCHED: RETURN_TO_LESSON,
  LAUNCHED: RETURN_TO_LESSON,
  IN_PROGRESS: "Return to Lesson (In Progress)",
  COMPLETED: RETURN_TO_LESSON,
  ABANDONED: RETURN_TO_LESSON,
};

export const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export const COMPLETED = "COMPLETED" as const;
export const SCRIPT_URL_LIMIT = 1500;

export const PASSING_SCORE_DEFAULT = 70;
export const MAX_ATTEMPTS_DEFAULT = 3;
export const QUIZ_QUESTIONS_PER_WEEK = 5;
export const TEST_QUESTIONS_PER_UNIT = 20;

export const CURRICULUM_GENERATOR_WORKFLOW_ID =
  "curriculum-generator-workflow";

export const COMMON_TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Vancouver",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Asia/Kolkata",
  "Australia/Sydney",
  "Pacific/Auckland",
] as const;

// --- Goal plan builder (lesson widget templates) ---

export const GOAL_PLAN_TEMPLATES: GoalPlanTemplate[] = [
  {
    templateType: "career-goal",
    label: "Career Goal Plan",
    icon: "Target",
    description:
      "Define your career objective, map out milestones, and track action items to reach your goal.",
    defaultSections: [
      { label: "My Career Goal", type: "text", value: "" },
      { label: "Key Steps", type: "list", value: [] },
      { label: "Timeline", type: "timeline", value: [] },
      { label: "Action Items", type: "checklist", value: [] },
    ],
    defaultMilestones: [
      { title: "Research complete", completed: false },
      { title: "First draft of plan", completed: false },
      { title: "Mentor review", completed: false },
    ],
  },
  {
    templateType: "college-training",
    label: "College & Training Plan",
    icon: "GraduationCap",
    description:
      "Plan your post-secondary education path, from researching programs to submitting applications.",
    defaultSections: [
      { label: "My Post-Secondary Goal", type: "text", value: "" },
      { label: "Schools or Programs I'm Considering", type: "list", value: [] },
      { label: "Admission Requirements", type: "list", value: [] },
      { label: "Application Timeline", type: "timeline", value: [] },
      { label: "Financial Aid Plan", type: "text", value: "" },
      { label: "Application Checklist", type: "checklist", value: [] },
    ],
    defaultMilestones: [
      { title: "Programs researched", completed: false },
      { title: "Applications submitted", completed: false },
      { title: "Financial aid filed", completed: false },
    ],
  },
  {
    templateType: "smart-goal",
    label: "SMART Goal Plan",
    icon: "Lightbulb",
    description:
      "Set a Specific, Measurable, Achievable, Relevant, and Time-bound goal with a clear action plan.",
    defaultSections: [
      { label: "My SMART Goal", type: "text", value: "" },
      { label: "Why This Goal Matters to Me", type: "text", value: "" },
      { label: "Obstacles I Might Face", type: "list", value: [] },
      { label: "Resources & Support I Need", type: "list", value: [] },
      { label: "Steps to Achieve My Goal", type: "checklist", value: [] },
    ],
    defaultMilestones: [
      { title: "Goal defined", completed: false },
      { title: "First progress check", completed: false },
      { title: "Goal achieved", completed: false },
    ],
  },
  {
    templateType: "job-search",
    label: "Job Search Plan",
    icon: "Briefcase",
    description:
      "Organize your job search with target roles, networking steps, and application tracking.",
    defaultSections: [
      { label: "Target Job Role & Industry", type: "text", value: "" },
      { label: "Companies I'm Interested In", type: "list", value: [] },
      { label: "Skills to Highlight", type: "list", value: [] },
      { label: "Job Search Timeline", type: "timeline", value: [] },
      { label: "Application & Networking Checklist", type: "checklist", value: [] },
    ],
    defaultMilestones: [
      { title: "Resume finalized", completed: false },
      { title: "10 applications submitted", completed: false },
      { title: "First interview completed", completed: false },
    ],
  },
  {
    templateType: "career-exploration",
    label: "Career Exploration Plan",
    icon: "Compass",
    description:
      "Explore career fields that interest you, identify relevant job titles, and plan your next steps.",
    defaultSections: [
      { label: "Career Field I'm Exploring", type: "text", value: "" },
      { label: "Job Titles I'm Interested In", type: "list", value: [] },
      { label: "Why This Field Interests Me", type: "text", value: "" },
      { label: "Actions I'll Take to Explore", type: "list", value: [] },
      { label: "Exploration Timeline", type: "timeline", value: [] },
    ],
    defaultMilestones: [
      { title: "Career field identified", completed: false },
      { title: "Job shadow or informational interview completed", completed: false },
      { title: "Next step decided", completed: false },
    ],
  },
  {
    templateType: "skills-development",
    label: "Skills Development Plan",
    icon: "TrendingUp",
    description:
      "Identify skills you want to build, plan practice activities, and track evidence of your growth.",
    defaultSections: [
      { label: "Skills I Want to Develop", type: "text", value: "" },
      { label: "Practice Activities", type: "checklist", value: [] },
      { label: "Evidence of My Growth", type: "list", value: [] },
    ],
    defaultMilestones: [
      { title: "Target skills defined", completed: false },
      { title: "First practice session completed", completed: false },
      { title: "Growth evidence collected", completed: false },
    ],
  },
  {
    templateType: "30-day-action",
    label: "30-Day Action Plan",
    icon: "CalendarDays",
    description:
      "Break a goal into specific weekly actions and checkpoints over the next 30 days.",
    defaultSections: [
      { label: "My 30-Day Goal", type: "text", value: "" },
      { label: "Weekly Checkpoints", type: "timeline", value: [] },
      { label: "Action Items", type: "checklist", value: [] },
    ],
    defaultMilestones: [
      { title: "Week 1 checkpoint", completed: false },
      { title: "Week 2 checkpoint", completed: false },
      { title: "Week 3 checkpoint", completed: false },
      { title: "30-day goal achieved", completed: false },
    ],
  },
  {
    templateType: "semester-goal-map",
    label: "Semester Goal Map",
    icon: "Map",
    description:
      "Set long-term goals for the semester and break them down into monthly milestones.",
    defaultSections: [
      { label: "My Semester Goal", type: "text", value: "" },
      { label: "Monthly Milestones", type: "timeline", value: [] },
      { label: "Resources & Support Needed", type: "list", value: [] },
    ],
    defaultMilestones: [
      { title: "Month 1 milestone", completed: false },
      { title: "Month 2 milestone", completed: false },
      { title: "Month 3 milestone", completed: false },
      { title: "Semester goal achieved", completed: false },
    ],
  },
  {
    templateType: "interview-prep",
    label: "Interview Preparation Plan",
    icon: "MessageSquare",
    description:
      "Prepare for interviews by researching your target company, practicing key questions, and building your schedule.",
    defaultSections: [
      { label: "Target Company & Role", type: "text", value: "" },
      { label: "Questions to Prepare", type: "list", value: [] },
      { label: "Practice Schedule", type: "checklist", value: [] },
      { label: "Preparation Timeline", type: "timeline", value: [] },
    ],
    defaultMilestones: [
      { title: "Company research complete", completed: false },
      { title: "Mock interview completed", completed: false },
      { title: "Interview ready", completed: false },
    ],
  },
  {
    templateType: "financial-plan",
    label: "Financial Plan",
    icon: "DollarSign",
    description:
      "Plan your budget, set savings goals, and analyze education and training costs.",
    defaultSections: [
      { label: "My Budget Overview", type: "text", value: "" },
      { label: "Savings Goals", type: "list", value: [] },
      { label: "Education & Training Costs", type: "list", value: [] },
      { label: "Financial Action Steps", type: "checklist", value: [] },
    ],
    defaultMilestones: [
      { title: "Budget created", completed: false },
      { title: "Savings goal set", completed: false },
      { title: "Education costs researched", completed: false },
    ],
  },
];
