import type {
  CurriculumTemplateListItem,
  CurriculumUnitSummary,
  CurriculumLessonDetail,
  QuizDetail,
  StudentProgressMap,
} from "./types";

export const MOCK_TEMPLATES: CurriculumTemplateListItem[] = [
  {
    id: "tmpl_6week_teks",
    name: "36-Week TEKS Career Readiness Starter",
    slug: "36-week-teks-career-readiness-starter",
    description:
      "Template starter for a 36-week TEKS-aligned career readiness program built on the shared curriculum platform.",
    modelType: "SIX_WEEK",
    totalWeeks: 36,
    unitCount: 6,
  },
];

export const MOCK_UNITS: CurriculumUnitSummary[] = [
  {
    id: "unit_1",
    name: "Career Foundation & Goal Setting",
    description: "Build identity, awareness, and direction",
    order: 1,
    toolType: "NONE",
    teksCode: "\u00a7127.1",
    teksDescription: "Career Development",
    weekCount: 6,
    isUnlocked: true,
    completionPercent: 0,
  },
  {
    id: "unit_2",
    name: "Resume Mastery",
    description: "Master resume building with AI-powered feedback",
    order: 2,
    toolType: "CV_ANALYSIS",
    teksCode: "\u00a7130.002",
    teksDescription: "Career Preparation I",
    weekCount: 6,
    isUnlocked: false,
    completionPercent: 0,
  },
  {
    id: "unit_3",
    name: "Communication & Confidence",
    description: "Develop speaking and presentation skills",
    order: 3,
    toolType: "SPEECH_COACH",
    teksCode: "\u00a7130.003",
    teksDescription: "Career Preparation II",
    weekCount: 6,
    isUnlocked: false,
    completionPercent: 0,
  },
  {
    id: "unit_4",
    name: "Interview Readiness",
    description: "Practice and master job interview skills",
    order: 4,
    toolType: "AI_INTERVIEW",
    teksCode: "\u00a7130.004",
    teksDescription: "Interview Skills",
    weekCount: 6,
    isUnlocked: false,
    completionPercent: 0,
  },
  {
    id: "unit_5",
    name: "Work Simulations & Scenarios",
    description: "Experience realistic workplace scenarios",
    order: 5,
    toolType: "WORK_SIMULATION",
    teksCode: "\u00a7130.005",
    teksDescription: "Workplace Skills",
    weekCount: 6,
    isUnlocked: false,
    completionPercent: 0,
  },
  {
    id: "unit_6",
    name: "Capstone & Career Readiness",
    description: "Apply all skills in a comprehensive capstone project",
    order: 6,
    toolType: "ALL",
    teksCode: "\u00a7127.4",
    teksDescription: "Project-Based Research",
    weekCount: 6,
    isUnlocked: false,
    completionPercent: 0,
  },
];

export const MOCK_LESSON: CurriculumLessonDetail = {
  id: "lesson_1_1_1",
  title: "Understanding Your Strengths & Interests",
  objective:
    "Students will identify their top 3 personal strengths and career interests using self-assessment tools.",
  order: 1,
  instructionContent: [
    {
      type: "h2",
      children: [{ text: "What Are Your Strengths?" }],
    },
    {
      type: "p",
      children: [
        {
          text: "Everyone has unique strengths that make them valuable in the workplace. Today, we will explore what strengths are and how to identify yours.",
        },
      ],
    },
  ],
  toolActivityConfig: null,
  reflectionPrompt:
    "What are three strengths you discovered about yourself today? How might these strengths help you in a career?",
  durationMinutes: 60,
  vocabulary: [
    "Strengths",
    "Interests",
    "Self-assessment",
    "Career cluster",
    "Transferable skills",
  ],
  teksCode: "\u00a7127.1(c)(1)(A)",
  teksObjective:
    "Identify personal strengths, interests, and aptitudes as they relate to career development.",
  isCompleted: false,
  isUnlocked: true,
};

export const MOCK_QUIZ: QuizDetail = {
  id: "quiz_1_1",
  title: "Week 1 Quiz: Strengths & Interests",
  questions: [
    {
      id: "q1",
      questionText:
        "Which of the following BEST describes a transferable skill?",
      options: [
        { id: "a", text: "A skill that can only be used in one specific job" },
        {
          id: "b",
          text: "A skill that can be applied across multiple careers and industries",
        },
        { id: "c", text: "A skill that requires a college degree" },
        { id: "d", text: "A skill that is only learned in school" },
      ],
      order: 1,
      teksCode: "\u00a7127.1(c)(1)(A)",
    },
  ],
  bestScore: null,
};

export const MOCK_PROGRESS: StudentProgressMap = {
  classId: "cls_1",
  classCurriculumId: "class_curr_1",
  overallPercent: 0,
  units: MOCK_UNITS.map((unit) => ({
    unitId: unit.id,
    unitName: unit.name,
    isUnlocked: unit.isUnlocked,
    completionPercent: unit.completionPercent,
    weeks: [],
  })),
};
