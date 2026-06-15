import type {
  GoalPlan,
  GoalPlanChecklistItem,
  GoalPlanListItem,
  GoalPlanTimelineEntry,
} from "@thorneai/types/curriculum";
import type { GoalPlanTemplate } from "./types";

export type {
  GoalPlanListItem,
  GoalPlanTimelineEntry,
  GoalPlanChecklistItem,
};

// --- Instantiation helper ---

function createId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2);
}

export function instantiatePlan(template: GoalPlanTemplate): GoalPlan {
  return {
    templateType: template.templateType,
    title: template.label,
    sections: template.defaultSections.map((section) => ({
      ...section,
      id: createId(),
      value: section.type === "text" ? section.value : [...section.value],
    })) as GoalPlan["sections"],
    milestones: (template.defaultMilestones ?? []).map((m) => ({
      ...m,
      id: createId(),
    })),
    lastUpdated: new Date().toISOString(),
  };
}
