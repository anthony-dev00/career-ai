import { OPTION_LETTERS } from "@/lib/curriculum/constants";

export function getAssessmentProgressPercent(answeredCount: number, totalCount: number) {
  if (totalCount <= 0) return 0;
  return Math.round((answeredCount / totalCount) * 100);
}

export function getAssessmentOptionLabel(index: number) {
  return OPTION_LETTERS[index] ?? String.fromCharCode(65 + index);
}
