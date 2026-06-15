"use client";

import { Badge } from "@/components/ui/badge";
import type { GoalPlan } from "@thorneai/types/curriculum";
import { computeGoalPlanProgress } from "@/components/curriculum/widgets/goal-plan-builder/utils";
import { getProgressVariant } from "../utils";
import { ReadOnlySection } from "./ReadOnlySection";
import { ReadOnlyMilestones } from "./ReadOnlyMilestones";

interface GoalPlanReadOnlyViewerProps {
  plan: GoalPlan;
}

export function GoalPlanReadOnlyViewer({ plan }: GoalPlanReadOnlyViewerProps) {
  const progress = computeGoalPlanProgress(plan);
  const variant = getProgressVariant(progress);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-foreground">{plan.title}</h3>
        <Badge variant={variant} className="text-sm tabular-nums">
          {progress}% complete
        </Badge>
      </div>

      {plan.sections.map((section) => (
        <ReadOnlySection key={section.id} section={section} />
      ))}

      {plan.milestones.length > 0 && (
        <ReadOnlyMilestones milestones={plan.milestones} />
      )}
    </div>
  );
}
