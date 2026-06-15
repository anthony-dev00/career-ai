"use client";

import * as React from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { Pill, ProgressBar, View } from "@instructure/ui";
import { cn } from "@/lib/utils";
import { useLessonWorkspace } from "@/components/providers/lesson-workspace-provider";
import { StepTimer } from "./StepTimer";
import type { ActivityStepState } from "@thorneai/types/curriculum";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ActivityStep {
  /** Stable ID that maps to workspace storage key */
  stepId: string;
  label: string;
  description?: string;
  /** Optional countdown duration in minutes */
  durationMinutes?: number;
}

interface ActivityStepperProps {
  steps: ActivityStep[];
  className?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ActivityStepper({ steps, className }: ActivityStepperProps) {
  const { workspace, isLoading, completeStep } = useLessonWorkspace();

  // Hydrate from persisted workspace data
  const persistedSteps =
    (workspace.activitySteps as Record<string, ActivityStepState> | null) ?? {};

  // Derive local step state (merge persisted into defaults)
  const [stepState, setStepState] = React.useState<
    Record<string, ActivityStepState>
  >(() => {
    const initial: Record<string, ActivityStepState> = {};
    for (const step of steps) {
      initial[step.stepId] = persistedSteps[step.stepId] ?? {
        completed: false,
      };
    }
    return initial;
  });

  // Keep local state in sync if workspace loads after mount (e.g. SSR hydration)
  React.useEffect(() => {
    if (isLoading) return;
    setStepState((prev) => {
      const merged: Record<string, ActivityStepState> = {};
      for (const step of steps) {
        merged[step.stepId] = persistedSteps[step.stepId] ?? prev[step.stepId] ?? {
          completed: false,
        };
      }
      return merged;
    });
    // Only re-run when workspace finishes loading
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  const handleToggleStep = (stepId: string) => {
    const current = stepState[stepId];
    const now = new Date().toISOString();

    const updated: Record<string, ActivityStepState> = {
      ...stepState,
      [stepId]: current?.completed
        ? // Unchecking: clear completion but keep startedAt
          { ...current, completed: false, completedAt: undefined }
        : // Checking: mark complete
          {
            completed: true,
            startedAt: current?.startedAt ?? now,
            completedAt: now,
          },
    };

    setStepState(updated);
    completeStep(updated);
  };

  const handleStepStart = (stepId: string) => {
    // Record startedAt the first time a timer is started for a step
    if (stepState[stepId]?.startedAt) return;
    const updated: Record<string, ActivityStepState> = {
      ...stepState,
      [stepId]: {
        ...stepState[stepId],
        startedAt: new Date().toISOString(),
      },
    };
    setStepState(updated);
    completeStep(updated);
  };

  // -------------------------------------------------------------------------
  // Derived values
  // -------------------------------------------------------------------------

  const completedCount = steps.filter(
    (s) => stepState[s.stepId]?.completed,
  ).length;
  const totalCount = steps.length;
  const allDone = completedCount === totalCount && totalCount > 0;

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  if (isLoading) {
    return (
      <View
        as="div"
        background="secondary"
        borderWidth="small"
        borderColor="primary"
        borderRadius="medium"
        padding="medium"
        className={className}
      >
        <div className="animate-pulse space-y-3">
          <div className="h-4 w-1/3 rounded bg-muted" />
          <div className="h-2 w-full rounded bg-muted" />
          {steps.map((s) => (
            <div key={s.stepId} className="h-10 rounded bg-muted" />
          ))}
        </div>
      </View>
    );
  }

  return (
    <div className={cn("relative", className)}>
      <div className="sticky top-0 z-10 rounded-t-lg border border-b-0 border-border bg-background/95 px-4 py-3 backdrop-blur-sm">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-medium text-foreground">
            {allDone ? (
              <span className="text-green-600 dark:text-green-400">
                All steps complete 🎉
              </span>
            ) : (
              <>
                Step{" "}
                <span className="text-primary">
                  {Math.min(completedCount + 1, totalCount)}
                </span>{" "}
                of {totalCount}
              </>
            )}
          </p>
          <span className="text-xs text-muted-foreground">
            {completedCount}/{totalCount} completed
          </span>
        </div>

        {/* Overall progress bar (single InstUI ProgressBar — segmented look kept for individual steps below) */}
        <ProgressBar
          screenReaderLabel="Steps completed"
          valueNow={completedCount}
          valueMax={totalCount}
          size="x-small"
          color={allDone ? "primary" : "primary"}
        />
      </div>

      <div className="divide-y divide-border rounded-b-lg border border-t-0 border-border">
        {steps.map((step, index) => {
          const state = stepState[step.stepId];
          const isCompleted = state?.completed ?? false;
          const isActive = !isCompleted && index === completedCount;

          return (
            <div
              key={step.stepId}
              className={cn(
                "flex flex-col gap-2 px-4 py-3 transition-colors",
                isCompleted && "bg-green-500/5",
                isActive && "bg-primary/5",
              )}
            >
              {/* Step row */}
              <div className="flex items-start gap-3">
                {/* Checkbox button */}
                <button
                  type="button"
                  onClick={() => handleToggleStep(step.stepId)}
                  aria-label={
                    isCompleted
                      ? `Mark step ${index + 1} incomplete`
                      : `Mark step ${index + 1} complete`
                  }
                  className="mt-0.5 shrink-0 text-muted-foreground transition-colors hover:text-primary"
                >
                  {isCompleted ? (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  ) : (
                    <Circle className="h-5 w-5" />
                  )}
                </button>

                {/* Step content */}
                <div className="flex-1 space-y-0.5">
                  <p
                    className={cn(
                      "text-sm font-medium leading-snug",
                      isCompleted && "text-muted-foreground line-through",
                    )}
                  >
                    <span className="mr-1.5 text-muted-foreground">
                      {index + 1}.
                    </span>
                    {step.label}
                  </p>
                  {step.description && (
                    <p className="text-xs text-muted-foreground">
                      {step.description}
                    </p>
                  )}
                </div>

                {/* Duration badge (collapsed when not active) */}
                {step.durationMinutes && !isCompleted && (
                  <Pill color="info">{step.durationMinutes}m</Pill>
                )}
              </div>

              {/* Timer — only shown for the active step if it has a duration */}
              {step.durationMinutes && isActive && (
                <div className="ml-8">
                  <StepTimer
                    durationMinutes={step.durationMinutes}
                    stepLabel={step.label}
                    onStart={() => handleStepStart(step.stepId)}
                    onExpire={() => {
                      // Timer expiry doesn't auto-complete the step,
                      // toast is fired inside StepTimer
                    }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
