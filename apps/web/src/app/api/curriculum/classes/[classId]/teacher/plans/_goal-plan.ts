import type { GoalPlan, GoalPlanTeacherComment } from "@/lib/curriculum/types";

function asGoalPlan(value: unknown): GoalPlan | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const plan = value as Record<string, unknown>;
  if (typeof plan.templateType !== "string" || typeof plan.title !== "string") {
    return null;
  }

  const sectionsRaw = Array.isArray(plan.sections) ? plan.sections : [];
  const milestonesRaw = Array.isArray(plan.milestones) ? plan.milestones : [];
  const sections: GoalPlan["sections"] = [];

  for (const section of sectionsRaw) {
    if (!section || typeof section !== "object") {
      continue;
    }

    const rawSection = section as Record<string, unknown>;
    if (typeof rawSection.id !== "string" || typeof rawSection.label !== "string") {
      continue;
    }

    if (rawSection.type === "text" && typeof rawSection.value === "string") {
      sections.push({
        id: rawSection.id,
        label: rawSection.label,
        type: "text",
        value: rawSection.value,
      });
      continue;
    }

    if (rawSection.type === "list" && Array.isArray(rawSection.value)) {
      sections.push({
        id: rawSection.id,
        label: rawSection.label,
        type: "list",
        value: rawSection.value
          .filter(
            (item): item is { id: string; text: string } =>
              !!item &&
              typeof item === "object" &&
              typeof (item as { id?: unknown }).id === "string" &&
              typeof (item as { text?: unknown }).text === "string",
          )
          .map((item) => ({ id: item.id, text: item.text })),
      });
      continue;
    }

    if (rawSection.type === "timeline" && Array.isArray(rawSection.value)) {
      sections.push({
        id: rawSection.id,
        label: rawSection.label,
        type: "timeline",
        value: rawSection.value
          .filter(
            (entry): entry is { id: string; date: string; description: string } =>
              !!entry &&
              typeof entry === "object" &&
              typeof (entry as { id?: unknown }).id === "string" &&
              typeof (entry as { date?: unknown }).date === "string" &&
              typeof (entry as { description?: unknown }).description === "string",
          )
          .map((entry) => ({
            id: entry.id,
            date: entry.date,
            description: entry.description,
          })),
      });
      continue;
    }

    if (rawSection.type === "checklist" && Array.isArray(rawSection.value)) {
      sections.push({
        id: rawSection.id,
        label: rawSection.label,
        type: "checklist",
        value: rawSection.value
          .filter(
            (item): item is { id: string; text: string; checked: boolean; deadline?: string } =>
              !!item &&
              typeof item === "object" &&
              typeof (item as { id?: unknown }).id === "string" &&
              typeof (item as { text?: unknown }).text === "string" &&
              typeof (item as { checked?: unknown }).checked === "boolean" &&
              (!("deadline" in (item as Record<string, unknown>)) ||
                typeof (item as { deadline?: unknown }).deadline === "string" ||
                typeof (item as { deadline?: unknown }).deadline === "undefined"),
          )
          .map((item) => ({
            id: item.id,
            text: item.text,
            checked: item.checked,
            deadline: item.deadline,
          })),
      });
    }
  }

  const milestones = milestonesRaw
    .filter(
      (milestone): milestone is { id: string; title: string; completed: boolean; dueDate?: string } =>
        !!milestone &&
        typeof milestone === "object" &&
        typeof (milestone as { id?: unknown }).id === "string" &&
        typeof (milestone as { title?: unknown }).title === "string" &&
        typeof (milestone as { completed?: unknown }).completed === "boolean" &&
        (!("dueDate" in (milestone as Record<string, unknown>)) ||
          typeof (milestone as { dueDate?: unknown }).dueDate === "string" ||
          typeof (milestone as { dueDate?: unknown }).dueDate === "undefined"),
    )
    .map((milestone) => ({
      id: milestone.id,
      title: milestone.title,
      completed: milestone.completed,
      dueDate: milestone.dueDate,
    }));

  const lastUpdated =
    typeof plan.lastUpdated === "string" && plan.lastUpdated.trim().length > 0
      ? plan.lastUpdated
      : "";

  const teacherReviewComments = plan.teacherReview && typeof plan.teacherReview === "object"
    ? (plan.teacherReview as Record<string, unknown>).comments
    : undefined;

  return {
    templateType: plan.templateType,
    title: plan.title,
    sections,
    milestones,
    lastUpdated,
    teacherReview: Array.isArray(teacherReviewComments)
      ? {
          comments: teacherReviewComments.filter(
            (comment): comment is GoalPlanTeacherComment =>
              !!comment &&
              typeof comment === "object" &&
              typeof (comment as { id?: unknown }).id === "string" &&
              typeof (comment as { sectionId?: unknown }).sectionId === "string" &&
              typeof (comment as { teacherId?: unknown }).teacherId === "string" &&
              typeof (comment as { teacherName?: unknown }).teacherName === "string" &&
              typeof (comment as { comment?: unknown }).comment === "string" &&
              typeof (comment as { createdAt?: unknown }).createdAt === "string" &&
              typeof (comment as { updatedAt?: unknown }).updatedAt === "string",
          ),
        }
      : undefined,
  };
}

export function normalizeGoalPlan(
  value: unknown,
  workspaceUpdatedAt?: Date | null,
): GoalPlan | null {
  const plan = asGoalPlan(value);
  if (!plan) {
    return null;
  }

  if (typeof plan.lastUpdated === "string" && plan.lastUpdated.trim().length > 0) {
    return plan;
  }

  if (workspaceUpdatedAt instanceof Date) {
    return {
      ...plan,
      lastUpdated: workspaceUpdatedAt.toISOString(),
    };
  }

  return {
    ...plan,
    lastUpdated: new Date().toISOString(),
  };
}
