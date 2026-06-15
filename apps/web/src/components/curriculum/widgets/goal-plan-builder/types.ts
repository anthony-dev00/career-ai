export interface GoalPlanBuilderProps {
  classId: string;
  lessonId: string;
  /** Optional: pre-select a specific template type and skip the template picker */
  templateType?: string;
  /**
   * When true, goal plan edits persist only in the browser (localStorage).
   * Use for teacher "View as student" where the workspace API returns 403.
   */
  localWorkspaceOnly?: boolean;
}

// Types live under lib/curriculum (plan data vs template types).
export type { GoalPlanTemplate } from "@/lib/curriculum/types";
export type { GoalPlanTemplateSection } from "@/lib/curriculum/types";
export type {
  GoalPlanListItem as ListItem,
  GoalPlanListItem,
  GoalPlanTimelineEntry as TimelineEntry,
  GoalPlanTimelineEntry,
  GoalPlanChecklistItem as ChecklistItem,
  GoalPlanChecklistItem,
} from "@/lib/curriculum/plan-templates";

// Section value aliases kept for backward compat within this widget
export type TextSectionValue = string;
export type ListSectionValue = import("@thorneai/types/curriculum").GoalPlanListItem[];
export type TimelineSectionValue = import("@thorneai/types/curriculum").GoalPlanTimelineEntry[];
export type ChecklistSectionValue = import("@thorneai/types/curriculum").GoalPlanChecklistItem[];
