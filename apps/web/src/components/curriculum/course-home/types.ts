import type {
  ClassCurriculumOverview,
  CurriculumOverviewContext,
  CurriculumOverviewUnit,
  TemplateCurriculumOverview,
} from "@/lib/curriculum/types";

export type OverviewData =
  | ClassCurriculumOverview
  | TemplateCurriculumOverview;

export type NextActionState =
  | { kind: "catch-up"; unitId: string; unitName: string; href: string }
  | { kind: "continue"; unitId: string; unitName: string; href: string }
  | { kind: "review"; unitId: string; unitName: string; href: string }
  | { kind: "wait" }
  | { kind: "empty" }
  | { kind: "preview-only" };

export interface CourseHomeViewModel {
  context: CurriculumOverviewContext;
  title: string;
  subtitle: string;
  units: CurriculumOverviewUnit[];
  totalCount: number;
  completedCount: number;
  progressPct: number;
  nextAction: NextActionState;
}

export interface ModuleRowProps {
  unit: CurriculumOverviewUnit;
  context: CurriculumOverviewContext;
  index: number;
  href: string;
  isNextAction: boolean;
}
