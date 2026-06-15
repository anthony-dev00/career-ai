import type { TourStep } from "@/components/tour/tour-types";

export interface ModuleTourStep extends TourStep {
  /** Next.js route path where this step should be shown. If omitted, the step is shown on the module's base route. */
  route?: string;
}

export interface ModuleTourConfig {
  moduleId: string;
  steps: ModuleTourStep[];
  route: string; // Base route for the module
}

export interface ModuleTourState {
  completed: boolean;
  currentStep: number;
  completedAt: string | null;
}

export interface ModuleTourStatusResponse {
  completed: boolean;
  currentStep: number;
}
