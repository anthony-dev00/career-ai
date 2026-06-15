"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { GoalPlan } from "@thorneai/types/curriculum";

export interface WorkspaceData {
  journalContent: unknown;
  /** Per-step journal entries keyed by stepKey (e.g. `plate-step-1`). */
  activityJournals: Record<string, unknown> | null;
  assessmentResponses: unknown;
  goalPlanData: GoalPlan | null;
  activitySteps: unknown;
  careerSearchHistory: unknown;
  financialPlanData: unknown;
  updatedAt: string | null;
}

type WorkspaceFields = Partial<Omit<WorkspaceData, "updatedAt">>;

export const EMPTY_WORKSPACE: WorkspaceData = {
  journalContent: null,
  activityJournals: null,
  assessmentResponses: null,
  goalPlanData: null,
  activitySteps: null,
  careerSearchHistory: null,
  financialPlanData: null,
  updatedAt: null,
};

const AUTO_SAVE_DELAY_MS = 5_000;

export function useLessonWorkspaceQuery(classId: string, lessonId: string) {
  const queryClient = useQueryClient();
  // Memoise so identity-stable callers (useCallback below) don't churn on every
  // render — addresses the react-hooks/exhaustive-deps warning.
  const queryKey = useMemo(
    () => ["lesson-workspace", classId, lessonId] as const,
    [classId, lessonId],
  );
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // Pending per-step journal edits awaiting a flush. One shared timer
  // (`debounceTimers.current.activityJournals`) drains the whole map so
  // we never have two concurrent PUTs writing the `activityJournals`
  // column — see `saveActivityJournal` below.
  const pendingActivityJournalsRef = useRef<Record<string, unknown>>({});

  // Clear all pending debounce timers on unmount so stale mutations don't
  // fire after the student navigates away from the lesson page.
  useEffect(() => {
    const timers = debounceTimers.current;
    return () => {
      Object.values(timers).forEach(clearTimeout);
    };
  }, []);

  // ── Load workspace from server ────────────────────────────────────────────
  const { data: queryData, isLoading, isError } = useQuery({
    queryKey,
    queryFn: async () => {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lessonId}/workspace`,
      );
      if (!res.ok) throw new Error("Failed to load workspace");
      const json = (await res.json()) as { data: WorkspaceData | null };
      return json.data ?? EMPTY_WORKSPACE;
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const workspace = queryData ?? EMPTY_WORKSPACE;

  // ── Save mutation with optimistic update ──────────────────────────────────
  const mutation = useMutation({
    mutationFn: async (fields: WorkspaceFields) => {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lessonId}/workspace`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(fields),
        },
      );
      if (!res.ok) throw new Error("Failed to save workspace");
      const json = (await res.json()) as { data: WorkspaceData };
      return json.data;
    },
    onMutate: async (fields) => {
      // Cancel in-flight refetches so they don't overwrite optimistic state
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<WorkspaceData>(queryKey);
      // Immediately apply the change in the cache
      queryClient.setQueryData<WorkspaceData>(queryKey, (old) => ({
        ...(old ?? EMPTY_WORKSPACE),
        ...fields,
      }));
      return { previous };
    },
    onError: (_err, _fields, context) => {
      // Roll back to pre-mutation snapshot on failure
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });

  // ── Per-field debounced save ──────────────────────────────────────────────
  // Depend on `mutation.mutate` (stable per TanStack Query) instead of the
  // whole `mutation` object which is recreated every render.
  const { mutate } = mutation;
  const debouncedSave = useCallback(
    (field: keyof WorkspaceFields, value: unknown) => {
      if (debounceTimers.current[field]) {
        clearTimeout(debounceTimers.current[field]);
      }
      debounceTimers.current[field] = setTimeout(() => {
        mutate({ [field]: value });
      }, AUTO_SAVE_DELAY_MS);
    },
    [mutate],
  );

  // ── Public mutation API ───────────────────────────────────────────────────
  const saveJournal = useCallback(
    (content: unknown) => debouncedSave("journalContent", content),
    [debouncedSave],
  );

  // Per-activity journal save.
  //
  // Previously this maintained one debounce timer per stepKey, which
  // could fire two mutations concurrently against the same JSON column.
  // Server writes overwrote the whole `activityJournals` value with the
  // body of the last request to land — and because TCP ordering isn't
  // guaranteed, the request that arrived second could be missing one
  // step's edit, silently dropping data.
  //
  // The fix: one shared debounce timer for *all* per-step edits, plus a
  // per-step pending map that survives reset. Every edit updates the
  // pending entry and pushes the single flush back by 5 s. On fire, we
  // merge the cache snapshot with the pending map and emit a single
  // mutation containing every dirty step — so there is never more than
  // one in-flight `activityJournals` write.
  const saveActivityJournal = useCallback(
    (stepKey: string, content: unknown) => {
      pendingActivityJournalsRef.current[stepKey] = content;
      const field = "activityJournals";
      if (debounceTimers.current[field]) {
        clearTimeout(debounceTimers.current[field]);
      }
      debounceTimers.current[field] = setTimeout(() => {
        const pending = pendingActivityJournalsRef.current;
        if (Object.keys(pending).length === 0) return;
        const current =
          (queryClient.getQueryData<WorkspaceData>(queryKey)?.activityJournals ?? {}) as Record<
            string,
            unknown
          >;
        const next = { ...current, ...pending };
        pendingActivityJournalsRef.current = {};
        mutate({ activityJournals: next });
      }, AUTO_SAVE_DELAY_MS);
    },
    [mutate, queryClient, queryKey],
  );

  const saveAssessment = useCallback(
    (responses: unknown) => debouncedSave("assessmentResponses", responses),
    [debouncedSave],
  );

  const saveGoalPlan = useCallback(
    (data: GoalPlan | null) => debouncedSave("goalPlanData", data),
    [debouncedSave],
  );

  const { mutateAsync } = mutation;
  const saveGoalPlanImmediate = useCallback(
    async (data: GoalPlan | null) => {
      if (debounceTimers.current["goalPlanData"]) {
        clearTimeout(debounceTimers.current["goalPlanData"]);
        delete debounceTimers.current["goalPlanData"];
      }
      await mutateAsync({ goalPlanData: data });
    },
    [mutateAsync],
  );

  const completeStep = useCallback(
    (steps: unknown) => debouncedSave("activitySteps", steps),
    [debouncedSave],
  );

  const saveCareerSearch = useCallback(
    (history: unknown) => debouncedSave("careerSearchHistory", history),
    [debouncedSave],
  );

  const saveFinancialPlan = useCallback(
    (data: unknown) => debouncedSave("financialPlanData", data),
    [debouncedSave],
  );

  return {
    workspace,
    isLoading,
    isError,
    isSaving: mutation.isPending,
    saveJournal,
    saveActivityJournal,
    saveAssessment,
    saveGoalPlan,
    saveGoalPlanImmediate,
    completeStep,
    saveCareerSearch,
    saveFinancialPlan,
  };
}
