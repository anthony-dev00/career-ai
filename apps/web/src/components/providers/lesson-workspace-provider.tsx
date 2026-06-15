"use client";

import * as React from "react";
import type { GoalPlan } from "@thorneai/types/curriculum";
import {
  useLessonWorkspaceQuery,
  type WorkspaceData,
} from "@/hooks/curriculum/useLessonWorkspace";

type GoalPlanDraft = Omit<GoalPlan, "lastUpdated"> & { lastUpdated?: string };

export interface LessonWorkspaceContextValue {
  workspace: WorkspaceData;
  isLoading: boolean;
  isError: boolean;
  isSaving: boolean;

  // Mutation API (debounced, 5-second auto-save)
  saveJournal: (content: unknown) => void;
  /** Per-step journal save — every activity-step journal persists to its own slot. */
  saveActivityJournal: (stepKey: string, content: unknown) => void;
  saveAssessment: (responses: unknown) => void;
  saveGoalPlan: (data: GoalPlan | null) => void;
  saveGoalPlanImmediate: (data: GoalPlan | null) => Promise<void>;
  completeStep: (steps: unknown) => void;
  saveCareerSearch: (history: unknown) => void;
  saveFinancialPlan: (data: unknown) => void;

  // Backward compatibility with localStorage-era API
  setGoalPlanData: (data: GoalPlanDraft | null) => void;
  isStorageHydrated: boolean;
}

export const LessonWorkspaceContext = React.createContext<
  LessonWorkspaceContextValue | undefined
>(undefined);

export function LessonWorkspaceProvider({
  classId,
  lessonId,
  children,
}: {
  classId: string;
  lessonId: string;
  children: React.ReactNode;
}) {
  // Destructure individual values so memoization depends on stable references
  // (callback functions from useCallback are stable) rather than the whole object.
  const {
    workspace,
    isLoading,
    isError,
    isSaving,
    saveJournal,
    saveActivityJournal,
    saveAssessment,
    saveGoalPlan,
    saveGoalPlanImmediate,
    completeStep,
    saveCareerSearch,
    saveFinancialPlan,
  } = useLessonWorkspaceQuery(classId, lessonId);

  // Backward compat: maps old setGoalPlanData(draft) → saveGoalPlan(GoalPlan)
  const setGoalPlanData = React.useCallback(
    (data: GoalPlanDraft | null) => {
      saveGoalPlan(
        data
          ? ({
              ...data,
              lastUpdated: data.lastUpdated ?? new Date().toISOString(),
            } as GoalPlan)
          : null,
      );
    },
    [saveGoalPlan],
  );

  const value = React.useMemo<LessonWorkspaceContextValue>(
    () => ({
      workspace,
      isLoading,
      isError,
      isSaving,
      saveJournal,
      saveActivityJournal,
      saveAssessment,
      saveGoalPlan,
      saveGoalPlanImmediate,
      completeStep,
      saveCareerSearch,
      saveFinancialPlan,
      setGoalPlanData,
      isStorageHydrated: !isLoading,
    }),
    [
      workspace,
      isLoading,
      isError,
      isSaving,
      saveJournal,
      saveActivityJournal,
      saveAssessment,
      saveGoalPlan,
      saveGoalPlanImmediate,
      completeStep,
      saveCareerSearch,
      saveFinancialPlan,
      setGoalPlanData,
    ],
  );

  return (
    <LessonWorkspaceContext.Provider value={value}>
      {children}
    </LessonWorkspaceContext.Provider>
  );
}

export function useLessonWorkspace() {
  const context = React.useContext(LessonWorkspaceContext);
  if (!context) {
    throw new Error(
      "useLessonWorkspace must be used within a LessonWorkspaceProvider",
    );
  }
  return context;
}

export { useOptionalLessonWorkspace } from "./useOptionalLessonWorkspace";
