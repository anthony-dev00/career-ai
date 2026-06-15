export interface LessonActivity {
  /** "plate-step-N" — workspace storage key */
  stepKey: string;
  /** "activity-step-N" — DOM scroll target id */
  domId: string;
  stepNumber: number;
  title: string;
  widgetType: string | null;
  duration: number | null;
}

/**
 * Walk Plate / Markdoc-style instruction JSON and collect all activity-step nodes.
 *
 * Note: `stepKey = plate-step-${stepNumber}` is the slot key used for
 * per-activity journal persistence (`StudentLessonWorkspace.activity-
 * Journals[stepKey]`). The numbering scheme assumes `stepNumber` is
 * unique within a lesson — the AI pipeline guarantees this by starting
 * synthetic video-reflection step numbers above the max authored value
 * (see `lesson-workflow.ts → reflectionBase`). Authors editing the
 * curriculum manually still need to keep numbers unique; we log a
 * console warning here if a duplicate slips through so the regression
 * is visible in dev before it ships.
 */
export function extractLessonActivities(nodes: unknown): LessonActivity[] {
  const activities = walkActivities(nodes);
  if (typeof window !== "undefined" || process.env.NODE_ENV !== "production") {
    const seen = new Set<string>();
    for (const a of activities) {
      if (seen.has(a.stepKey)) {
        console.warn(
          `[extractLessonActivities] duplicate stepKey "${a.stepKey}" detected — the second activity's journal slot will overwrite the first. Re-number the activity-step blocks in the lesson source.`,
        );
        break;
      }
      seen.add(a.stepKey);
    }
  }
  return activities;
}

function walkActivities(nodes: unknown): LessonActivity[] {
  if (!Array.isArray(nodes)) return [];
  const activities: LessonActivity[] = [];
  for (const node of nodes) {
    if (node === null || typeof node !== "object") continue;
    const n = node as Record<string, unknown>;
    if (n.type === "activity-step") {
      const num = typeof n.stepNumber === "number" ? n.stepNumber : activities.length + 1;
      activities.push({
        stepKey: `plate-step-${num}`,
        domId: `activity-step-${num}`,
        stepNumber: num,
        title: typeof n.title === "string" && n.title ? n.title : `Step ${num}`,
        widgetType: typeof n.widgetType === "string" ? n.widgetType : null,
        duration: typeof n.duration === "number" ? n.duration : null,
      });
    } else if (Array.isArray(n.children)) {
      activities.push(...walkActivities(n.children));
    }
  }
  return activities;
}

/**
 * Walk Plate / Markdoc-style instruction JSON for activity-step nodes.
 */
export function lessonContentHasJournalWidget(nodes: unknown): boolean {
  if (!Array.isArray(nodes)) return false;
  for (const node of nodes) {
    if (node === null || typeof node !== "object") continue;
    const n = node as Record<string, unknown>;
    if (n.type === "activity-step" && n.widgetType === "journal") {
      return true;
    }
    if (Array.isArray(n.children) && lessonContentHasJournalWidget(n.children)) {
      return true;
    }
  }
  return false;
}
