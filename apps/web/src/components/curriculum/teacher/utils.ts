import type { GoalPlan, GoalPlanMilestone } from "@thorneai/types/curriculum";
import type {
  RawWorkspaceEntry,
  RawBatchStudentEntry,
  JournalTableRow,
  BatchViewStudentEntry,
  LessonOption,
  CurriculumUnit,
} from "./types";
import { daysUntilDate, normalizeGoalPlan } from "@/components/curriculum/widgets/goal-plan-builder/utils";
import {
  MILESTONE_STATUS,
  MILESTONE_DUE_SOON_THRESHOLD_DAYS,
  PROGRESS_THRESHOLD,
  PROGRESS_VARIANT,
} from "./constants";

function countWordsInString(text: string): number {
  const trimmed = text.trim();
  if (trimmed.length === 0) return 0;
  return trimmed.split(/\s+/).length;
}

/** Count total words across all GoalPlan sections and milestones */
export function computeGoalPlanWordCount(plan: GoalPlan | null): number {
  if (!plan) return 0;

  let count = countWordsInString(plan.title);

  for (const section of plan.sections) {
    switch (section.type) {
      case "text":
        count += countWordsInString(section.value);
        break;
      case "list":
        for (const item of section.value) {
          count += countWordsInString(item.text);
        }
        break;
      case "timeline":
        for (const entry of section.value) {
          count += countWordsInString(entry.description);
        }
        break;
      case "checklist":
        for (const item of section.value) {
          count += countWordsInString(item.text);
        }
        break;
    }
  }

  for (const milestone of plan.milestones) {
    count += countWordsInString(milestone.title);
  }

  return count;
}

/** Format a timestamp as relative time (e.g. "2h ago", "3d ago") */
export function formatRelativeTime(isoString: string | null): string {
  if (!isoString) return "\u2014";

  const date = new Date(isoString);
  if (isNaN(date.getTime())) return "\u2014";

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();

  if (diffMs < 0) return "just now";

  const diffMinutes = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMinutes < 1) return "just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

/** Get the badge variant for a GoalPlan progress percentage */
export function getProgressVariant(progress: number) {
  if (progress === PROGRESS_THRESHOLD.COMPLETE) return PROGRESS_VARIANT.COMPLETE;
  if (progress >= PROGRESS_THRESHOLD.HIGH) return PROGRESS_VARIANT.HIGH;
  if (progress >= PROGRESS_THRESHOLD.MEDIUM) return PROGRESS_VARIANT.MEDIUM;
  return PROGRESS_VARIANT.LOW;
}

/** Derive display status for a read-only milestone */
export function milestoneReadOnlyStatus(milestone: GoalPlanMilestone) {
  if (milestone.completed) return MILESTONE_STATUS.DONE;
  if (!milestone.dueDate) return MILESTONE_STATUS.NO_DATE;

  const days = daysUntilDate(milestone.dueDate);
  if (days === null) return MILESTONE_STATUS.NO_DATE;
  if (days < 0) return MILESTONE_STATUS.OVERDUE;
  if (days <= MILESTONE_DUE_SOON_THRESHOLD_DAYS) return MILESTONE_STATUS.DUE_SOON;
  return MILESTONE_STATUS.ON_TRACK;
}

/** Flatten curriculum units into a list of lesson options for the selector */
export function buildLessonOptions(units: CurriculumUnit[]): LessonOption[] {
  return units.flatMap((unit) =>
    unit.weeks.flatMap((week, weekIndex) =>
      week.lessons.map((lesson) => ({
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        unitName: unit.name,
        weekNumber: weekIndex + 1,
        lessonOrder: lesson.order,
      })),
    ),
  );
}

/** Convert a raw batch student entry into a computed batch view entry */
export function toBatchViewEntry(entry: RawBatchStudentEntry): BatchViewStudentEntry {
  const goalPlanData = normalizeGoalPlan(entry.workspace?.goalPlanData);
  const lastEdited =
    entry.workspace?.updatedAt ?? entry.completedAt ?? entry.startedAt ?? null;
  const journalContent = Array.isArray(entry.workspace?.journalContent)
    ? (entry.workspace.journalContent as unknown[])
    : null;

  return {
    userId: entry.userId,
    userName: entry.userName,
    userEmail: entry.userEmail,
    status: entry.status,
    lastEdited,
    wordCount: computeGoalPlanWordCount(goalPlanData),
    goalPlanData,
    journalContent,
  };
}

/** Convert a raw workspace API entry into a table row with computed fields */
export function toJournalTableRow(entry: RawWorkspaceEntry): JournalTableRow {
  const goalPlanData = normalizeGoalPlan(entry.workspace?.goalPlanData);
  const lastEdited =
    entry.workspace?.updatedAt ?? entry.completedAt ?? entry.startedAt ?? null;
  const journalContent = Array.isArray(entry.workspace?.journalContent)
    ? (entry.workspace.journalContent as unknown[])
    : null;

  return {
    lessonId: entry.lessonId,
    lessonTitle: entry.lessonTitle,
    lessonOrder: entry.lessonOrder,
    status: entry.status,
    lastEdited,
    wordCount: computeGoalPlanWordCount(goalPlanData),
    goalPlanData,
    journalContent,
  };
}
