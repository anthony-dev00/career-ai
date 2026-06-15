import type {
  GoalPlan,
  CurriculumProgressStatus,
} from "@thorneai/types/curriculum";

/** Raw workspace data nested in the API response */
export interface RawWorkspaceData {
  journalContent: unknown | null;
  /** Per-step journal entries keyed by stepKey (`plate-step-N`). */
  activityJournals: Record<string, unknown> | null;
  assessmentResponses: unknown | null;
  goalPlanData: unknown | null;
  activitySteps: unknown | null;
  careerSearchHistory: unknown | null;
  financialPlanData: unknown | null;
  updatedAt: string;
}

/** Single entry as returned by GET /api/.../teacher/workspaces/[userId] */
export interface RawWorkspaceEntry {
  lessonId: string;
  lessonTitle: string;
  lessonOrder: number;
  status: CurriculumProgressStatus;
  startedAt: string | null;
  completedAt: string | null;
  workspace: RawWorkspaceData | null;
}

/** Pagination metadata from the API */
export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

/** Flat row for data table display (derived from RawWorkspaceEntry + computed fields) */
export interface JournalTableRow {
  lessonId: string;
  lessonTitle: string;
  lessonOrder: number;
  status: CurriculumProgressStatus;
  lastEdited: string | null;
  wordCount: number;
  goalPlanData: GoalPlan | null;
  journalContent: unknown[] | null;
}

/** Raw student entry from the batch workspace API */
export interface RawBatchStudentEntry {
  userId: string;
  userName: string;
  userEmail: string;
  status: CurriculumProgressStatus;
  startedAt: string | null;
  completedAt: string | null;
  workspace: RawWorkspaceData | null;
}

/** Raw response from GET /api/.../teacher/workspaces?lessonId=X */
export interface RawBatchWorkspaceResponse {
  lessonId: string;
  lessonTitle: string;
  students: RawBatchStudentEntry[];
}

/** Computed student entry for batch view display */
export interface BatchViewStudentEntry {
  userId: string;
  userName: string;
  userEmail: string;
  status: CurriculumProgressStatus;
  lastEdited: string | null;
  wordCount: number;
  goalPlanData: GoalPlan | null;
  journalContent: unknown[] | null;
}

/** Lesson option for the batch view lesson selector */
export interface LessonOption {
  lessonId: string;
  lessonTitle: string;
  unitName: string;
  weekNumber: number;
  lessonOrder: number;
}

/** Simplified class option for the class selector dropdown */
export interface ClassOption {
  id: string;
  name: string;
}

/** Raw class item shape from GET /api/curriculum/classes */
export interface RawClassItem {
  id: string;
  name: string;
  curriculum: unknown | null;
}

/** Curriculum unit shape as returned by the curriculum endpoint */
export interface CurriculumUnit {
  id: string;
  name: string;
  weeks: {
    lessons: { id: string; title: string; order: number }[];
  }[];
}
