"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { ACTIONS, EVENTS, STATUS, type EventHandler } from "react-joyride";
import {
  PAGE_TOUR_GROUPS,
  TOTAL_TOUR_STEPS,
  getGlobalStepNumber,
  type PageTourGroup,
} from "@/lib/tour/page-steps";
import { useDomReady } from "./useDomReady";
import { useOptionalTourStatus } from "./TourStatusProvider";
import type { JoyrideStep } from "./tour-types";

interface UsePageTourOptions {
  group?: PageTourGroup;
  enabled: boolean;
  onCompleted?: () => void;
  onDismissed?: () => void;
  /** Called when the user clicks X — wrapper opens the guard modal. */
  onExitRequested?: () => void;
}

async function postProgress(step: number): Promise<void> {
  try {
    await fetch("/api/tour/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step }),
    });
  } catch {
    console.warn("[usePageTour] Failed to save tour progress", { step });
  }
}

async function postComplete(): Promise<void> {
  try {
    await fetch("/api/tour/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    console.warn("[usePageTour] Failed to complete tour");
  }
}

export function usePageTour({
  group,
  enabled,
  onCompleted,
  onDismissed,
  onExitRequested,
}: UsePageTourOptions) {
  const router = useRouter();
  const pathname = usePathname();
  const ctx = useOptionalTourStatus();
  const [run, setRun] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [steps, setSteps] = useState<JoyrideStep[]>([]);
  const isNavigating = useRef(false);
  const completedRef = useRef(false);

  // Status from context if available, else fallback to completed=true.
  const tourStatus = ctx?.page ?? { completed: true, currentStep: 0 };

  const shouldRunTour = Boolean(
    enabled &&
      group &&
      !tourStatus.completed &&
      (tourStatus.currentStep === 0
        ? group.stepIndex === 1
        : tourStatus.currentStep === group.stepIndex),
  );

  // Wait for the first step's element to exist.
  const firstSelector = useMemo(() => {
    const first = group?.steps[0];
    return first && "element" in first && typeof first.element === "string"
      ? [first.element]
      : [];
  }, [group?.steps]);

  const { ready: domReady, timedOut } = useDomReady(firstSelector, {
    enabled: shouldRunTour,
    timeoutMs: 5000,
  });

  // Clear nav guard on pathname change (replaces 1000ms timer).
  useEffect(() => {
    isNavigating.current = false;
  }, [pathname]);

  const navigateToNextPage = useCallback(async () => {
    if (isNavigating.current || !group) return;
    isNavigating.current = true;
    const nextGroup = PAGE_TOUR_GROUPS.find(
      (g) => g.stepIndex === group.stepIndex + 1,
    );
    if (nextGroup) {
      await postProgress(nextGroup.stepIndex);
      ctx?.setOptimistic({
        page: { completed: false, currentStep: nextGroup.stepIndex },
      });
      router.push(nextGroup.page);
    } else {
      completedRef.current = true;
      await postComplete();
      ctx?.setOptimistic({ page: { completed: true, currentStep: 0 } });
      onCompleted?.();
      router.push("/dashboard");
    }
  }, [group, router, onCompleted, ctx]);

  const navigateToPrevPage = useCallback(async () => {
    if (isNavigating.current || !group) return;
    isNavigating.current = true;
    const prevGroup = PAGE_TOUR_GROUPS.find(
      (g) => g.stepIndex === group.stepIndex - 1,
    );
    if (prevGroup) {
      await postProgress(prevGroup.stepIndex);
      ctx?.setOptimistic({
        page: { completed: false, currentStep: prevGroup.stepIndex },
      });
      router.push(prevGroup.page);
    }
  }, [group, router, ctx]);

  const startTour = useCallback(async () => {
    if (!shouldRunTour || completedRef.current || !group) return;

    const { convertToJoyrideSteps } = await import("./tour-types");
    const joyrideSteps = convertToJoyrideSteps(group.steps);
    setSteps(joyrideSteps);
    setStepIndex(0);
    setRun(true);
  }, [shouldRunTour, group]);

  const onEvent: EventHandler = useCallback(
    (data) => {
      if (!group) return;
      const { action, index, status, type } = data;

      if (
        type === "tour:end" ||
        status === STATUS.FINISHED ||
        status === STATUS.SKIPPED
      ) {
        setRun(false);
        if (status === STATUS.FINISHED && !completedRef.current) {
          completedRef.current = true;
          void postComplete();
          ctx?.setOptimistic({ page: { completed: true, currentStep: 0 } });
          onCompleted?.();
          router.push("/dashboard");
        } else {
          onDismissed?.();
        }
      } else if (action === ACTIONS.CLOSE) {
        // Don't close — trigger exit guard instead. The wrapper's modal
        // will call remindLater() if the user chooses to pause.
        onExitRequested?.();
      } else if (type === EVENTS.TARGET_NOT_FOUND || type === EVENTS.ERROR) {
        console.warn("[usePageTour] Joyride could not render step", {
          group: group.title,
          index,
          type,
        });
        const isLastStep = index >= steps.length - 1;
        if (isLastStep) {
          setRun(false);
          void navigateToNextPage();
        } else {
          setStepIndex(index + 1);
        }
      } else if (action === ACTIONS.NEXT && type === "step:after") {
        const isLastStep = index === steps.length - 1;
        if (isLastStep) {
          setRun(false);
          void navigateToNextPage();
        } else {
          setStepIndex(index + 1);
          const liveRegion = document.getElementById("page-tour-live-region");
          if (liveRegion) {
            const globalStep = getGlobalStepNumber(group.stepIndex, index + 1);
            liveRegion.textContent = `${group.title}: step ${globalStep} of ${TOTAL_TOUR_STEPS}`;
          }
        }
      } else if (action === ACTIONS.PREV && type === "step:after") {
        if (index === 0) {
          setRun(false);
          void navigateToPrevPage();
        } else {
          setStepIndex(index - 1);
          const liveRegion = document.getElementById("page-tour-live-region");
          if (liveRegion) {
            const globalStep = getGlobalStepNumber(group.stepIndex, index - 1);
            liveRegion.textContent = `${group.title}: step ${globalStep} of ${TOTAL_TOUR_STEPS}`;
          }
        }
      } else if (type === "step:before") {
        const liveRegion = document.getElementById("page-tour-live-region");
        if (liveRegion) {
          const globalStep = getGlobalStepNumber(group.stepIndex, index);
          liveRegion.textContent = `${group.title}: step ${globalStep} of ${TOTAL_TOUR_STEPS}`;
        }
      }
    },
    [
      steps.length,
      group,
      navigateToNextPage,
      navigateToPrevPage,
      onExitRequested,
      onCompleted,
      onDismissed,
      ctx,
      router,
    ],
  );

  // Start the tour when DOM is ready; advance past the group on timeout so
  // the user isn't pinned to a group whose anchors will never render.
  useEffect(() => {
    if (!shouldRunTour) return;
    if (domReady) {
      void startTour();
    } else if (timedOut) {
      console.warn(
        "[usePageTour] DOM ready timed out for group",
        group?.stepIndex,
        "- advancing to next group",
      );
      void navigateToNextPage();
    }
    return () => {
      setRun(false);
    };
  }, [
    shouldRunTour,
    domReady,
    timedOut,
    startTour,
    group,
    navigateToNextPage,
  ]);

  const remindLater = useCallback(async () => {
    if (!group) return;
    await postProgress(group.stepIndex);
    ctx?.setOptimistic({
      page: { completed: false, currentStep: group.stepIndex },
    });
    setRun(false);
    onDismissed?.();
  }, [group, ctx, onDismissed]);

  return {
    run,
    stepIndex,
    steps,
    onEvent,
    isLoading: false,
    shouldRunTour,
    remindLater,
  };
}
