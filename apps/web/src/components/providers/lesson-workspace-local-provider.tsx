"use client";

import * as React from "react";
import type { GoalPlan } from "@thorneai/types/curriculum";
import {
  EMPTY_WORKSPACE,
  type WorkspaceData,
} from "@/hooks/curriculum/useLessonWorkspace";
import {
  LessonWorkspaceContext,
  type LessonWorkspaceContextValue,
} from "@/components/providers/lesson-workspace-provider";

type GoalPlanDraft = Omit<GoalPlan, "lastUpdated"> & { lastUpdated?: string };

const LOCAL_SAVE_MS = 400;

function localStorageKey(classId: string, lessonId: string) {
  return `thorne:lesson-workspace-local:${classId}:${lessonId}`;
}

const noop = () => {};

/**
 * Browser-only workspace for contexts where the lesson workspace API is unavailable
 * (e.g. teacher "View as student" preview). Persists goal plan data to localStorage.
 */
export function LessonWorkspaceLocalProvider({
  classId,
  lessonId,
  children,
}: {
  classId: string;
  lessonId: string;
  children: React.ReactNode;
}) {
  const [workspace, setWorkspace] = React.useState<WorkspaceData>(EMPTY_WORKSPACE);
  const [hydrated, setHydrated] = React.useState(false);
  const saveTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(localStorageKey(classId, lessonId));
      if (raw) {
        const parsed = JSON.parse(raw) as { goalPlanData?: GoalPlan | null };
        if (parsed && "goalPlanData" in parsed) {
          setWorkspace((w) => ({
            ...w,
            goalPlanData: parsed.goalPlanData ?? null,
          }));
        }
      }
    } catch {
      // ignore corrupt storage
    } finally {
      setHydrated(true);
    }
  }, [classId, lessonId]);

  React.useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, []);

  const persist = React.useCallback(
    (next: WorkspaceData) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        try {
          window.localStorage.setItem(
            localStorageKey(classId, lessonId),
            JSON.stringify({ goalPlanData: next.goalPlanData }),
          );
        } catch {
          // quota / private mode
        }
      }, LOCAL_SAVE_MS);
    },
    [classId, lessonId],
  );

  const saveGoalPlan = React.useCallback(
    (data: GoalPlan | null) => {
      setWorkspace((prev) => {
        const next = { ...prev, goalPlanData: data };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const saveGoalPlanImmediate = React.useCallback(
    async (data: GoalPlan | null) => {
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
      setWorkspace((prev) => ({ ...prev, goalPlanData: data }));
      try {
        window.localStorage.setItem(
          localStorageKey(classId, lessonId),
          JSON.stringify({ goalPlanData: data }),
        );
      } catch {
        // quota / private mode
      }
    },
    [classId, lessonId],
  );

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

  // Local mode also tracks per-step journal content (in-memory only, no
  // localStorage) so the Plate editor used by widgets like LessonJournal
  // can show what the previewer typed within the session. Was previously
  // a noop, which meant per-step journal edits inside teacher preview
  // were silently dropped instead of round-tripping through the
  // editor's controlled-value state.
  const saveActivityJournal = React.useCallback(
    (stepKey: string, content: unknown) => {
      setWorkspace((prev) => {
        const map = (prev.activityJournals ?? {}) as Record<string, unknown>;
        return {
          ...prev,
          activityJournals: { ...map, [stepKey]: content },
        };
      });
    },
    [],
  );

  // Lesson-level journal also moves to in-memory state for the same
  // reason — preview should reflect what was typed.
  const saveJournal = React.useCallback((content: unknown) => {
    setWorkspace((prev) => ({ ...prev, journalContent: content }));
  }, []);

  const value = React.useMemo<LessonWorkspaceContextValue>(
    () => ({
      workspace,
      isLoading: false,
      isError: false,
      isSaving: false,
      saveJournal,
      saveActivityJournal,
      saveAssessment: noop,
      saveGoalPlan,
      saveGoalPlanImmediate,
      completeStep: noop,
      saveCareerSearch: noop,
      saveFinancialPlan: noop,
      setGoalPlanData,
      isStorageHydrated: hydrated,
    }),
    [
      workspace,
      saveJournal,
      saveActivityJournal,
      saveGoalPlan,
      saveGoalPlanImmediate,
      setGoalPlanData,
      hydrated,
    ],
  );

  return (
    <LessonWorkspaceContext.Provider value={value}>
      {children}
    </LessonWorkspaceContext.Provider>
  );
}
