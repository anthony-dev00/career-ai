// --- Enums ---

export type CurriculumModelType =
  | "FOUR_WEEK"
  | "SIX_WEEK"
  | "NINE_WEEK"
  | "FIFTY_TWO_WEEK"
  | "ONE_SEMESTER"
  | "TWO_SEMESTER";

export type CurriculumToolType =
  | "NONE"
  | "CV_ANALYSIS"
  | "CV_BUILDER"
  | "AI_INTERVIEW"
  | "SPEECH_COACH"
  | "WORK_SIMULATION"
  | "ALL";

export type CurriculumProgressStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "COMPLETED";

export type OrganizationMemberRole = "STUDENT" | "TEACHER" | "ORG_ADMIN";

// --- Class Types ---

export interface Class {
  id: string;
  name: string;
  description: string | null;
  organizationId: string;
  teacherId: string;
  isActive: boolean;
  startsAt: string | null;
  createdAt: string;
}

export interface ClassEnrollment {
  id: string;
  classId: string;
  studentId: string;
  enrolledAt: string;
  isActive: boolean;
}

export interface ClassWithDetails extends Class {
  teacherName: string;
  studentCount: number;
  curriculum: { templateName: string; modelType: CurriculumModelType } | null;
}

// --- Tool Activity Config ---

export interface ToolActivityConfig {
  toolType: CurriculumToolType;
  careerCluster?: string;
  jobRole?: string;
  /** For Speech Coach: pre-generated script text */
  script?: string;
  /** Additional query params for tool deep link */
  additionalParams?: Record<string, string>;
}

// --- Question Option ---

export interface QuestionOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

// --- API Response Types ---

export interface CurriculumTemplateListItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  modelType: CurriculumModelType;
  totalWeeks: number;
  unitCount: number;
}

export interface CurriculumTemplateDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  modelType: CurriculumModelType;
  totalWeeks: number;
  units: CurriculumUnitSummary[];
}

export interface CurriculumUnitSummary {
  id: string;
  name: string;
  description: string | null;
  order: number;
  toolType: CurriculumToolType | null;
  teksCode: string | null;
  teksDescription: string | null;
  weekCount: number;
  /** Computed from student progress */
  isUnlocked: boolean;
  completionPercent: number;
}

export interface CurriculumUnitDetail {
  id: string;
  name: string;
  description: string | null;
  order: number;
  toolType: CurriculumToolType | null;
  teksCode: string | null;
  teksDescription: string | null;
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
  /** Computed */
  lessonsCompleted: number;
  quizScore: number | null;
  testScore: number | null;
  testPassed: boolean | null;
  /** ISO due date when pacing is configured */
  dueDate?: string | null;
  isOverdue?: boolean;
}

export interface CurriculumLessonDetail {
  id: string;
  title: string;
  objective: string | null;
  order: number;
  /** Plate.js JSON AST */
  instructionContent: unknown;
  toolActivityConfig: ToolActivityConfig | null;
  reflectionPrompt: string | null;
  durationMinutes: number;
  vocabulary: string[];
  teksCode: string | null;
  teksObjective: string | null;
  /** Computed */
  isCompleted: boolean;
  isUnlocked: boolean;
}

export interface QuizDetail {
  id: string;
  title: string;
  questions: QuizQuestionDisplay[];
  /** Computed: previous best score */
  bestScore: number | null;
}

export interface QuizQuestionDisplay {
  id: string;
  questionText: string;
  /** Options WITHOUT isCorrect field (hidden from student) */
  options: Omit<QuestionOption, "isCorrect">[];
  order: number;
  teksCode: string | null;
}

export interface TestDetail {
  id: string;
  title: string;
  questionCount: number;
  passingScore: number;
  maxAttempts: number;
  questions: QuizQuestionDisplay[];
  /** Computed */
  attemptsTaken: number;
  bestScore: number | null;
  hasPassed: boolean;
}

// --- Submission Types ---

export interface QuestionAnswer {
  questionId: string;
  selectedOptionId: string;
}

export interface QuizSubmitRequest {
  answers: QuestionAnswer[];
}

export interface QuizSubmitResponse {
  score: number;
  total: number;
  percentage: number;
  results: QuestionResult[];
}

export interface QuestionResult {
  questionId: string;
  selectedOptionId: string;
  correctOptionId: string;
  isCorrect: boolean;
  explanation: string | null;
}

export interface TestSubmitRequest {
  answers: QuestionAnswer[];
}

export interface TestSubmitResponse {
  score: number;
  total: number;
  percentage: number;
  passed: boolean;
  attemptNumber: number;
  attemptsRemaining: number;
  results: QuestionResult[];
}

// --- Progress Types ---

export interface StudentProgressMap {
  classId: string;
  classCurriculumId: string;
  overallPercent: number;
  units: UnitProgress[];
}

export interface UnitProgress {
  unitId: string;
  unitName: string;
  isUnlocked: boolean;
  completionPercent: number;
  weeks: WeekProgress[];
}

export interface WeekProgress {
  weekId: string;
  weekNumber: number;
  lessonsTotal: number;
  lessonsCompleted: number;
  quizBestScore: number | null;
  testBestScore: number | null;
  testPassed: boolean | null;
}

// --- Teacher Dashboard Types ---

export interface TeacherStudentProgress {
  userId: string;
  userName: string;
  userEmail: string;
  overallPercent: number;
  currentUnit: string;
  quizAverage: number | null;
  testAverage: number | null;
  journalCount: number;
  planCount: number;
  toolScoreAvg: number | null;
  toolCompletionCount: number;
  peerReviewsGiven: number;
  peerReviewsReceived: number;
}

// --- Enrollment Types ---

export interface EnrollRequest {
  templateId: string;
}

export interface EnrollResponse {
  classCurriculumId: string;
  templateId: string;
}

// --- Class CRUD Types ---

export interface CreateClassRequest {
  name: string;
  description?: string;
}

export interface CreateClassResponse {
  classId: string;
  name: string;
  createdBy: string;
}

export interface UpdateClassRequest {
  name?: string;
  description?: string;
}

// --- Subscription Types ---

export interface SubscribedTemplateSummary {
  id: string;
  name: string;
  description: string | null;
  modelType: CurriculumModelType;
  totalWeeks: number;
  unitCount: number;
  subscribedAt: string;
}

export interface OrgSubscriptionEntry {
  templateId: string;
  templateName: string;
  description: string | null;
  modelType: CurriculumModelType;
  totalWeeks: number;
  availableGrades: number[];
  isSubscribed: boolean;
  subscribedAt: string | null;
  classCount: number;
}

export type EnrollmentStatus = "ACTIVE" | "PENDING";

export interface ClassEnrolledStudent {
  /** Real User.id for ACTIVE rows; null for PENDING (pre-sign-up) rows. */
  userId: string | null;
  /** Present only on PENDING rows — opaque id for the pending enrollment queue entry. */
  pendingEnrollmentId?: string;
  name: string;
  email: string;
  status: EnrollmentStatus;
  enrolledAt: string;
}

export interface OrgMemberOption {
  userId: string | null;
  name: string | null;
  email: string;
  role: OrganizationMemberRole;
  status: "ACTIVE" | "INVITED";
}

export interface AddStudentsRequest {
  studentIds?: string[];
  emails?: string[];
}

export interface AddStudentsResponse {
  added: string[];
  alreadyEnrolled: string[];
  notFound: string[];
  notEligible: string[];
  pendingInvited: string[];
}

export interface RemoveStudentResponse {
  removed: boolean;
}

// --- Class Curriculum Overview ---

export interface ClassCurriculumOverview {
  id: string;
  templateId: string;
  name: string;
  template: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    modelType: CurriculumModelType;
    totalWeeks: number;
  };
  units: CurriculumUnitSummary[];
}

// --- Week Detail (full view, not summary) ---

export interface CurriculumWeekDetail {
  id: string;
  weekNumber: number;
  title: string;
  description: string | null;
  order: number;
  lessons: WeekLessonSummary[];
  quiz: WeekQuizSummary | null;
  test: WeekTestSummary | null;
}

export interface WeekLessonSummary {
  id: string;
  title: string;
  objective: string | null;
  order: number;
  durationMinutes: number;
  teksCode: string | null;
  teksObjective: string | null;
  /** Computed */
  isCompleted: boolean;
  isUnlocked: boolean;
}

export interface WeekQuizSummary {
  id: string;
  title: string;
  questionCount: number;
  /** Computed */
  bestScore: number | null;
}

export interface WeekTestSummary {
  id: string;
  title: string;
  questionCount: number;
  passingScore: number;
  maxAttempts: number;
  /** Computed */
  attemptsTaken: number;
  bestScore: number | null;
  hasPassed: boolean;
}

// --- Lesson Completion ---

export interface LessonCompleteRequest {
  reflection?: string;
  toolSessionId?: string;
}

export interface LessonCompleteResponse {
  status: "COMPLETED";
  completedAt: string;
}

// --- Progressive Unlock ---

export interface UnitUnlockResponse {
  isUnlocked: boolean;
}

export interface UnlockStatusMap {
  units: Record<string, boolean>;
  lessons: Record<string, boolean>;
  quizzes: Record<string, boolean>;
  tests: Record<string, boolean>;
}

// --- Teacher Question Detail (includes isCorrect) ---

export interface CurriculumQuestionDetail {
  id: string;
  questionText: string;
  /** Full options WITH isCorrect (teacher-facing) */
  options: QuestionOption[];
  explanation: string | null;
  order: number;
  teksCode: string | null;
}

// --- Results Aggregation (Teacher Dashboard) ---

export interface ResultsAggregation {
  userId: string;
  classId: string;
  overallLessonPercent: number;
  overallQuizAverage: number | null;
  overallTestAverage: number | null;
  units: UnitResults[];
}

export interface UnitResults {
  unitId: string;
  unitName: string;
  order: number;
  lessonsTotal: number;
  lessonsCompleted: number;
  lessonCompletionPercent: number;
  quizzes: QuizResultSummary[];
  quizAverageScore: number | null;
  test: TestResultSummary | null;
}

export interface QuizResultSummary {
  quizId: string;
  quizTitle: string;
  weekNumber: number;
  bestScore: number | null;
  attempts: number;
}

export interface TestResultSummary {
  testId: string;
  testTitle: string;
  bestScore: number | null;
  passed: boolean;
  attempts: number;
  maxAttempts: number;
}

// --- Goal Plan Types ---

export type GoalPlanSectionType = "text" | "list" | "timeline" | "checklist";

export interface GoalPlanListItem {
  id: string;
  text: string;
}

export interface GoalPlanTimelineEntry {
  id: string;
  date: string;
  description: string;
}

export interface GoalPlanChecklistItem {
  id: string;
  text: string;
  checked: boolean;
  deadline?: string;
}

interface BaseGoalPlanSection {
  id: string;
  label: string;
}

export interface TextGoalPlanSection extends BaseGoalPlanSection {
  type: "text";
  value: string;
}

export interface ListGoalPlanSection extends BaseGoalPlanSection {
  type: "list";
  value: GoalPlanListItem[];
}

export interface TimelineGoalPlanSection extends BaseGoalPlanSection {
  type: "timeline";
  value: GoalPlanTimelineEntry[];
}

export interface ChecklistGoalPlanSection extends BaseGoalPlanSection {
  type: "checklist";
  value: GoalPlanChecklistItem[];
}

export type GoalPlanSection =
  | TextGoalPlanSection
  | ListGoalPlanSection
  | TimelineGoalPlanSection
  | ChecklistGoalPlanSection;

export interface GoalPlanMilestone {
  id: string;
  title: string;
  dueDate?: string;
  completed: boolean;
}

export interface GoalPlanTeacherComment {
  id: string;
  sectionId: string;
  teacherId: string;
  teacherName: string;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export interface GoalPlanTeacherReview {
  comments: GoalPlanTeacherComment[];
}

export interface GoalPlan {
  templateType: string;
  title: string;
  sections: GoalPlanSection[];
  milestones: GoalPlanMilestone[];
  lastUpdated: string;
  teacherReview?: GoalPlanTeacherReview;
}

// --- Lesson Workspace Types ---

export interface StudentLessonWorkspace {
  lessonId: string;
  classId: string;
  goalPlanData: GoalPlan | null;
}

export interface ActivityStepState {
  completed: boolean;
  startedAt?: string;
  completedAt?: string;
}

export interface QuizDetail {
  id: string;
  title: string;
  questions: QuizQuestionDisplay[];
  /** Computed: previous best score as percentage (0-100), or null */
  bestScore: number | null;
}

export interface QuizQuestionDisplay {
  id: string;
  questionText: string;
  /** Options WITHOUT isCorrect field (hidden from student) */
  options: Omit<QuestionOption, "isCorrect">[];
  order: number;
  teksCode: string | null;
}

export interface QuizSubmitRequest {
  answers: QuestionAnswer[];
}

export interface QuestionAnswer {
  questionId: string;
  selectedOptionId: string;
}

export interface QuizSubmitResponse {
  score: number;
  total: number;
  percentage: number;
  results: QuestionResult[];
}

export type BudgetCategoryId =
  | "housing"
  | "food"
  | "transport"
  | "education"
  | "savings"
  | "personal"
  | string;
 
export interface BudgetCategory {
  id: BudgetCategoryId;
  label: string;
  monthlyAmount: number;
  /** Colour hint for the pie chart slice (hsl CSS var token or hex) */
  color?: string;
}
 
export interface SalaryEntry {
  id: string;
  careerTitle: string;
  /** Annual salary in USD */
  annualSalary: number | null;
  /** Cost-of-living multiplier, e.g. 0.95 for a cheaper city */
  colMultiplier: number;
  /** Optional onetCode — used for pre-fill provenance tracking */
  onetCode?: string | null;
}
 
export interface FinancialPlan {
  /** Monthly gross income */
  monthlyIncome: number;
  categories: BudgetCategory[];
  salaryEntries: SalaryEntry[];
  lastUpdated: string;
}

export interface EducationPathOption {
  id: string;
  label: string;
  typicalYears: number;
  /** Total estimated tuition cost in USD */
  typicalCost: number;
}
 
export interface EducationROIInputs {
  careerId: string | null;
  careerTitle: string;
  /** Matches EducationPathOption.id */
  pathId: string;
  /** Actual years in school (user-editable after path selection) */
  years: number;
  /** Total tuition cost in USD */
  tuitionCost: number;
  /** Annual salary without education, in USD */
  currentSalary: number;
  /** Annual salary after completing education, in USD */
  postSalary: number;
  /** Annual raise percent, e.g. 3 means 3% */
  annualRaisePercent: number;
}
