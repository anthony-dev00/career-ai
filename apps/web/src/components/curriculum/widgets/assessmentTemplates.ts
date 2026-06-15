// ─── Assessment Schema Types ──────────────────────────────────────────────────

export type QuestionType = "likert" | "multiple_choice" | "ranking" | "short_answer";

export interface BaseQuestion {
  id: string;
  type: QuestionType;
  label: string;
  required: boolean;
}

export interface LikertQuestion extends BaseQuestion {
  type: "likert";
  /** Labels for scale endpoints. Defaults to "Strongly Disagree" / "Strongly Agree" */
  lowLabel?: string;
  highLabel?: string;
}

export interface MultipleChoiceQuestion extends BaseQuestion {
  type: "multiple_choice";
  options: string[];
}

export interface RankingQuestion extends BaseQuestion {
  type: "ranking";
  options: string[];
}

export interface ShortAnswerQuestion extends BaseQuestion {
  type: "short_answer";
  placeholder?: string;
}

export type AssessmentQuestion =
  | LikertQuestion
  | MultipleChoiceQuestion
  | RankingQuestion
  | ShortAnswerQuestion;

export interface AssessmentSchema {
  id: string;
  title: string;
  description?: string;
  questions: AssessmentQuestion[];
}

/** Persisted shape — keyed by question id */
export type AssessmentResponses = Record<
  string,
  number | string | string[] | null
>;

// ─── Preset Templates ─────────────────────────────────────────────────────────

export const ASSESSMENT_TEMPLATES: Record<string, AssessmentSchema> = {
  skills_self_rating: {
    id: "skills_self_rating",
    title: "Skills Self-Rating",
    description:
      "Rate your current confidence level across key subject areas and soft skills.",
    questions: [
      {
        id: "reading",
        type: "likert",
        label: "Reading & comprehension",
        lowLabel: "Not confident",
        highLabel: "Very confident",
        required: true,
      },
      {
        id: "writing",
        type: "likert",
        label: "Writing & communication",
        lowLabel: "Not confident",
        highLabel: "Very confident",
        required: true,
      },
      {
        id: "math",
        type: "likert",
        label: "Math & quantitative reasoning",
        lowLabel: "Not confident",
        highLabel: "Very confident",
        required: true,
      },
      {
        id: "tech",
        type: "likert",
        label: "Technology & digital tools",
        lowLabel: "Not confident",
        highLabel: "Very confident",
        required: true,
      },
      {
        id: "teamwork",
        type: "likert",
        label: "Teamwork & collaboration",
        lowLabel: "Not confident",
        highLabel: "Very confident",
        required: true,
      },
      {
        id: "leadership",
        type: "likert",
        label: "Leadership & initiative",
        lowLabel: "Not confident",
        highLabel: "Very confident",
        required: true,
      },
    ],
  },

  interest_inventory: {
    id: "interest_inventory",
    title: "Interest Inventory",
    description: "Discover which topics and environments excite you most.",
    questions: [
      {
        id: "career_cluster",
        type: "multiple_choice",
        label: "Which career area interests you most right now?",
        options: [
          "Business & Finance",
          "Technology & Engineering",
          "Healthcare & Science",
          "Arts & Communication",
          "Education & Social Services",
          "Skilled Trades & Manufacturing",
        ],
        required: true,
      },
      {
        id: "work_environment",
        type: "multiple_choice",
        label: "What kind of work environment appeals to you?",
        options: [
          "Fast-paced & dynamic",
          "Structured & predictable",
          "Creative & flexible",
          "Outdoors & hands-on",
        ],
        required: true,
      },
      {
        id: "problem_style",
        type: "multiple_choice",
        label: "How do you prefer to solve problems?",
        options: [
          "Analyse data and find patterns",
          "Brainstorm creative solutions",
          "Talk it through with others",
          "Follow a proven process",
        ],
        required: true,
      },
      {
        id: "interest_note",
        type: "short_answer",
        label:
          "Is there a specific job, industry, or topic you've always been curious about?",
        placeholder: "Share anything that comes to mind…",
        required: false,
      },
    ],
  },

  strengths_identifier: {
    id: "strengths_identifier",
    title: "Strengths Identifier",
    description: "Rank and reflect on the personal strengths you bring to any situation.",
    questions: [
      {
        id: "strengths_rank",
        type: "ranking",
        label: "Rank these strengths from your strongest (top) to least strong (bottom):",
        options: [
          "Problem-solving",
          "Communication",
          "Creativity",
          "Organisation",
          "Empathy",
          "Persistence",
        ],
        required: true,
      },
      {
        id: "top_strength_story",
        type: "short_answer",
        label:
          "Briefly describe a time your top strength helped you succeed at something.",
        placeholder: "Think of a specific moment — school, work, or life…",
        required: false,
      },
      {
        id: "strength_to_grow",
        type: "multiple_choice",
        label: "Which strength would you most like to develop further?",
        options: [
          "Problem-solving",
          "Communication",
          "Creativity",
          "Organisation",
          "Empathy",
          "Persistence",
        ],
        required: true,
      },
    ],
  },

  work_values_survey: {
    id: "work_values_survey",
    title: "Work Values Survey",
    description: "Understand what matters most to you in a career.",
    questions: [
      {
        id: "values_rank",
        type: "ranking",
        label: "Rank these work values from most important (top) to least important (bottom):",
        options: [
          "High income",
          "Job security",
          "Work-life balance",
          "Helping others",
          "Creative expression",
          "Prestige & status",
          "Independence & autonomy",
        ],
        required: true,
      },
      {
        id: "salary_vs_meaning",
        type: "likert",
        label: "I would take a lower-paying job if it felt meaningful.",
        lowLabel: "Strongly disagree",
        highLabel: "Strongly agree",
        required: true,
      },
      {
        id: "remote_pref",
        type: "multiple_choice",
        label: "What's your ideal work setup?",
        options: [
          "Fully remote",
          "Hybrid (mix of remote & in-person)",
          "Fully in-person",
          "No preference",
        ],
        required: true,
      },
    ],
  },

  readiness_check: {
    id: "readiness_check",
    title: "Readiness Check",
    description:
      "Gauge how prepared you feel for the upcoming unit or topic before diving in.",
    questions: [
      {
        id: "prior_knowledge",
        type: "likert",
        label: "I already know quite a bit about this topic.",
        lowLabel: "Not at all",
        highLabel: "Very much so",
        required: true,
      },
      {
        id: "confidence",
        type: "likert",
        label: "I feel confident I can complete this unit successfully.",
        lowLabel: "Not confident",
        highLabel: "Very confident",
        required: true,
      },
      {
        id: "motivation",
        type: "likert",
        label: "I am motivated and ready to engage with this material.",
        lowLabel: "Not motivated",
        highLabel: "Highly motivated",
        required: true,
      },
      {
        id: "concerns",
        type: "short_answer",
        label: "Is there anything specific you're worried or unsure about?",
        placeholder: "Share any concerns — there are no wrong answers…",
        required: false,
      },
    ],
  },
};
