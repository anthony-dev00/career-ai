// ─── Onboarding Interest Survey ───────────────────────────────

export type OnboardingGradeLevel =
  | "9th"
  | "10th"
  | "11th"
  | "12th"
  | "post-secondary";

export type OnboardingPriorExperience = "none" | "some" | "significant";

export interface OnboardingInterests {
  /** Student's preferred display name, collected if User.name was empty */
  name?: string;
  /** Career clusters and/or job titles the student is interested in */
  careerClusters: string[];
  /** Student's current grade level */
  gradeLevel: OnboardingGradeLevel | null;
  /** Self-reported prior career development experience */
  priorExperience: OnboardingPriorExperience | null;
}

// ─── Onboarding Step ──────────────────────────────────────────

export type OnboardingStepId =
  | "welcome"
  | "name"
  | "journal"
  | "survey"
  | "assessment"
  | "career-explorer"
  | "goal-builder"
  | "tool-launchers"
  | "ready";

export interface OnboardingStep {
  id: OnboardingStepId;
  /** Display label for progress indicator */
  label: string;
  /** Whether this step has a spotlight target in the DOM */
  hasSpotlight: boolean;
  /** data-onboarding attribute value to target, if hasSpotlight is true */
  spotlightTarget?: string;
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  { id: "welcome", label: "Welcome", hasSpotlight: false },
  { id: "name", label: "Your Name", hasSpotlight: false },
  { id: "journal", label: "Journal", hasSpotlight: false },
  { id: "survey", label: "About You", hasSpotlight: false },
  { id: "assessment", label: "Assessments", hasSpotlight: false },
  { id: "career-explorer", label: "Careers", hasSpotlight: false },
  { id: "goal-builder", label: "Goals", hasSpotlight: false },
  { id: "tool-launchers", label: "Tools", hasSpotlight: false },
  { id: "ready", label: "Ready!", hasSpotlight: false },
];

// ─── API Types ────────────────────────────────────────────────

export interface OnboardingStatusResponse {
  completed: boolean;
  interests: OnboardingInterests | null;
}

export interface OnboardingCompleteRequest {
  interests: OnboardingInterests;
}

export interface OnboardingCompleteResponse {
  success: boolean;
}

