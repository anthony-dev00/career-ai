export type ModuleKey = "cv" | "speech" | "interview" | "simulation";

export interface ModuleOverviewPolicy {
  module: ModuleKey;
  title: string;
  subtitle: string;
  ctaHref: string;
  ctaLabel: string;
  emptyTitle: string;
}

export const CORE_EMPTY_MESSAGE =
  "No completed runs yet. Start a new run to unlock analytics.";

export const MODULE_OVERVIEW_POLICY: Record<ModuleKey, ModuleOverviewPolicy> = {
  cv: {
    module: "cv",
    title: "Resume Overview",
    subtitle: "Track resume quality over time with section-level analytics.",
    ctaHref: "/cv/new",
    ctaLabel: "Start New Resume Run",
    emptyTitle: "No completed resume runs yet",
  },
  speech: {
    module: "speech",
    title: "Speech Overview",
    subtitle: "Measure speaking progress across completed practice sessions.",
    ctaHref: "/speech/coach",
    ctaLabel: "Start New Speech Run",
    emptyTitle: "No completed speech runs yet",
  },
  interview: {
    module: "interview",
    title: "Interview Overview",
    subtitle: "Review interview performance trends and scoring momentum.",
    ctaHref: "/interview/new",
    ctaLabel: "Start New Interview Run",
    emptyTitle: "No completed interview runs yet",
  },
  simulation: {
    module: "simulation",
    title: "Simulation Overview",
    subtitle: "Analyze score trends across your work simulation scenarios.",
    ctaHref: "/simulations/new",
    ctaLabel: "Start New Simulation Run",
    emptyTitle: "No completed simulation runs yet",
  },
};

export function getModuleOverviewPolicy(module: ModuleKey) {
  return MODULE_OVERVIEW_POLICY[module];
}
