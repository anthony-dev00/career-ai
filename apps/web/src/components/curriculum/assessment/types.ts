import type { ReactNode } from "react";

export type AssessmentTone = "info" | "success" | "warning" | "danger" | "neutral";

export interface AssessmentTrailItem {
  label: string;
  onClick?: () => void;
}

export interface AssessmentQuestionNavItem {
  id: string;
  label: string;
  isAnswered: boolean;
  isCurrent: boolean;
  isCorrect?: boolean;
}

export interface AssessmentStatItem {
  label: string;
  value: string;
  icon?: ReactNode;
}
