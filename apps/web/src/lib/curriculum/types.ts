// Re-export all types from the shared package for convenience
export * from "@thorneai/types/curriculum";

import type {
  ChecklistGoalPlanSection,
  ClassWithDetails,
  CurriculumToolType,
  GoalPlan,
  GoalPlanMilestone,
  ListGoalPlanSection,
  QuestionOption,
  QuestionResult,
  TextGoalPlanSection,
  TimelineGoalPlanSection,
  ToolActivityConfig,
} from "@thorneai/types/curriculum";

/** Section shape in a template before IDs are assigned (see `instantiatePlan`). */
export type GoalPlanTemplateSection =
  | Omit<TextGoalPlanSection, "id">
  | Omit<ListGoalPlanSection, "id">
  | Omit<TimelineGoalPlanSection, "id">
  | Omit<ChecklistGoalPlanSection, "id">;

export interface GoalPlanTemplate {
  templateType: string;
  label: string;
  icon: string;
  description: string;
  defaultSections: GoalPlanTemplateSection[];
  defaultMilestones?: Omit<GoalPlanMilestone, "id">[];
}

export interface ScorableQuestion {
  id: string;
  options: QuestionOption[];
  explanation: string | null;
}

export interface StudentAnswer {
  questionId: string;
  selectedOptionId: string;
}

export interface ScoringResult {
  score: number;
  total: number;
  percentage: number;
  results: QuestionResult[];
}

export interface CurriculumUnitDetail {
  id: string;
  name: string;
  description: string | null;
  order: number;
  toolType: CurriculumToolType | null;
  teksCode: string | null;
  weeks: CurriculumWeekSummary[];
}

export interface CurriculumWeekSummary {
  id: string;
  weekNumber: number;
  title: string;
  description: string | null;
  order: number;
  lessonCount: number;
  hasQuiz: boolean;
  hasTest: boolean;
  /** ID of the quiz for this week, if any */
  quizId: string | null;
  /** ID of the test for this week, if any */
  testId: string | null;
  /** Computed from student progress */
  lessonsCompleted: number;
  quizScore: number | null;
  testScore: number | null;
  testPassed: boolean | null;
  /** Time-based lock: week not yet available */
  isLocked?: boolean;
  /** When this week unlocks (ISO string), if locked */
  unlocksAt?: string;
  /** Teacher pacing deadline (ISO), if set */
  dueDate?: string | null;
  /** Past due and not fully complete (student) */
  isOverdue?: boolean;
}

/**
 * Used on /curriculum/browse — represents a class the current user
 * is associated with (enrolled in as student, teaching, or org-admin).
 */
export interface MyClassSummary {
  classId: string;
  className: string;
  teacherName: string;
  /** The curriculum template title assigned to this class, if any */
  curriculumTitle: string | null;
  /** Total number of lessons in the class curriculum */
  totalLessons: number;
  /** Lessons the student has completed; null for non-student roles */
  completedLessons: number | null;
  /** 0-100 or null for non-student roles */
  progressPercent: number | null;
  /** Student: any incomplete week past its due date */
  hasOverdueIncomplete?: boolean;
  /** Student: earliest due among incomplete weeks with a due date (ISO) */
  earliestIncompleteDueDate?: string | null;
}

/**
 * Used on /curriculum/browse — lightweight preview of a curriculum template.
 * Students see these as read-only preview cards.
 */
export interface CurriculumTemplateSummary {
  id: string;
  title: string;
  description: string | null;
  gradeLevel: string | null;
  subject: string | null;
  unitCount: number;
  /** How many classes are currently using this template */
  classCount: number;
}

// Overview context discriminator — keeps student delivery strictly class-scoped
export type CurriculumOverviewContext =
  | { kind: "class"; classId: string; className: string; teacherName: string }
  | { kind: "template"; templateId: string; templateName: string };

// Unit summary shape used in the overview list
export interface CurriculumOverviewUnit {
  id: string;
  name: string;
  description: string | null;
  order: number;
  teksCode: string | null;
  toolType: string | null;
  weekCount: number;
  lessonCount: number;
  /** Only present in class context */
  lessonsCompleted?: number;
  /** Derived lock/completion state */
  lockState: "locked" | "unlocked" | "completed";
  /** Student: incomplete week(s) in this unit past due */
  hasOverdueIncomplete?: boolean;
  /** Student: earliest due among incomplete weeks in this unit */
  earliestIncompleteDueDate?: string | null;
}

// Full payload returned by the class overview query
export interface ClassCurriculumOverview {
  classId: string;
  className: string;
  teacherName: string;
  curriculumName: string;
  units: CurriculumOverviewUnit[];
}

// Full payload returned by the template preview query
export interface TemplateCurriculumOverview {
  templateId: string;
  templateName: string;
  gradeLevel: string | null;
  subject: string | null;
  units: CurriculumOverviewUnit[];
}

export type MemberListResponse = {
  members: Array<{
    id: string;
    userId: string | null;
    email: string;
    name: string | null;
    role: "STUDENT" | "TEACHER" | "ORG_ADMIN";
    status: "ACTIVE" | "INVITED";
    joinedAt: string | null;
  }>;
};

export interface TeacherClassSummary {
  id: string;
  name: string;
  studentCount: number;
  curriculumName: string | null;
  teacherName: string; // useful for org admin grouped view
}

export interface TeacherPlanListItem {
  studentId: string;
  studentName: string;
  studentEmail: string;
  lessonId: string;
  lessonTitle: string;
  lessonOrder: number;
  templateType: string;
  lastUpdated: string;
  completionPercent: number;
  commentCount: number;
}

export interface TeacherPlanDetail extends TeacherPlanListItem {
  goalPlanData: GoalPlan;
}

export interface ClassStudentProgress {
  userId: string;
  userName: string;
  userEmail: string;
  overallPercent: number;
  currentUnit: string;
  quizAverage: number | null;
  testAverage: number | null;
}

export interface UnlockStatusMap {
  units: Record<string, boolean>;
  lessons: Record<string, boolean>;
  quizzes: Record<string, boolean>;
  tests: Record<string, boolean>;
}

export interface LessonToolSessionStatus {
  status: "NOT_LAUNCHED" | "LAUNCHED" | "IN_PROGRESS" | "COMPLETED" | "ABANDONED";
  score: number | null;
  completedAt: string | null;
  sessionId: string | null;
}

export interface ToolSessionWritePayload {
  toolType: "CV_ANALYSIS" | "SPEECH_COACH" | "AI_INTERVIEW" | "WORK_SIMULATION";
  sessionId: string;
  status: "LAUNCHED" | "IN_PROGRESS" | "COMPLETED" | "ABANDONED";
  score?: number | null;
  completedAt?: string | null;
}

export interface CurriculumLessonCarryForwardLesson {
  lessonId: string;
  title: string;
}

export interface CurriculumLessonViewerContextValue {
  classId: string;
  lessonId: string;
  isTeacher: boolean;
  /** True when a teacher is using "View as student" — workspace API is unavailable; widgets use local fallbacks. */
  isStudentPreview?: boolean;
  /** Shown in embedded Student Journal widgets (matches the lesson-level reflection prompt). */
  lessonJournalActivityPrompt?: string | null;
  lessonJournalCarryForwardLessons?: CurriculumLessonCarryForwardLesson[];
  lessonJournalReadOnly?: boolean;
  /** Returns empty string when the tool cannot be launched (e.g. NONE / unmapped). */
  resolveToolLaunchUrl: (toolType: string) => string;
  toolActivityConfig: ToolActivityConfig | null;
  toolSession: LessonToolSessionStatus | null;
  /** Estimated reading time per h2 section (lesson duration ÷ section count). Used by student PlateJS elements. */
  perSectionMinutes?: number;
  /**
   * Map from `plate-step-N` stepKey to the position-based display index (1, 2, 3...).
   * Used so the rendered step number is always sequential even when authored
   * `stepNumber` values are non-monotonic (legacy content with `stepNumber: 99`).
   */
  activityStepDisplayOrder?: Record<string, number>;
  /**
   * When false (the Lesson tab), `ActivityStepElement` renders a compact "Launch"
   * placeholder card and calls `onLaunchActivity(stepKey)` on click instead of
   * rendering the full widget inline. When true (focused activity tab) the
   * activity renders fully.
   */
  renderActivitiesInline?: boolean;
  /** Switch the parent LessonViewClient to the activity tab for this stepKey. */
  onLaunchActivity?: (stepKey: string) => void;
}

/** Aggregated stats for the class dashboard quick-stats row. */
export interface ClassQuickStats {
  studentCount: number;
  avgCompletionPercent: number | null;
  avgQuizScore: number | null;
  avgTestScore: number | null;
}

/** Active join code data for display on the dashboard. */
export interface JoinCodeData {
  code: string;
  isActive: boolean;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
  createdAt: string;
}

/** Full dashboard payload for the class detail page. */
export interface ClassDashboardData {
  class: ClassWithDetails;
  stats: ClassQuickStats;
  joinCode: JoinCodeData | null;
  curriculum: {
    templateName: string;
    modelType: string;
    unitCount: number;
  } | null;
}

/** Preview shown to student before confirming join. */
export interface JoinClassPreview {
  classId: string;
  className: string;
  teacherName: string;
  description: string | null;
  studentCount: number;
  curriculumName: string | null;
}

/** Payload for the template dropdown in ClassUpsertDialog. */
export interface TemplateDropdownItem {
  id: string;
  name: string;
  modelType: string;
  totalWeeks: number;
  availableGrades: number[];
}

/** Class-wide widget engagement summary returned by teacher/summary endpoint. */
export interface ClassWidgetSummary {
  totalStudents: number;
  avgCompletionPercent: number | null;
  avgQuizScore: number | null;
  avgTestScore: number | null;
  avgToolScore: number | null;
  journalParticipationPercent: number | null;
  planParticipationPercent: number | null;
  studentsNeedingAttentionCount: number;
  attentionThresholdPercent: number;
  units: Array<{ id: string; name: string }>;
}

