"use client";

import { Pill } from "@instructure/ui";
import type { GoalPlan } from "@thorneai/types/curriculum";
import { computeGoalPlanProgress } from "./utils";

export function ProgressBadge({ plan }: { plan: GoalPlan }) {
  const pct = computeGoalPlanProgress(plan);

  const color: "success" | "info" | "warning" | "primary" =
    pct === 100 ? "success" : pct >= 67 ? "info" : pct >= 34 ? "warning" : "primary";

  return <Pill color={color}>{pct}% complete</Pill>;
}
