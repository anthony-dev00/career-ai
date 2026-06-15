"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { ACTIONS, EVENTS, STATUS, type EventHandler } from "react-joyride";
import { getModuleTourConfig } from "@/lib/tour/modules/module-registry";
import { useDomReady } from "./useDomReady";
import { useOptionalTourStatus } from "./TourStatusProvider";
import type { JoyrideStep } from "./tour-types";

export interface UseModuleTourOptions {
  moduleId: string;
  enabled: boolean;
  onCompleted?: () => void;
  onDismissed?: () => void;
  /** Called when the user clicks X. */
  onExitRequested?: () => void;
}

export interface UseModuleTourReturn {
  run: boolean;
  stepIndex: number;
  steps: JoyrideStep[];
  onEvent: EventHandler;
  isActive: boolean;
  /** Saves progress (without completing) and stops the tour. */
  remindLater: () => Promise<void>;
}

export function useModuleTour({
  moduleId,
  enabled,
  onCompleted,
  onDismissed,
  onExitRequested,
}: UseModuleTourOptions): UseModuleTourReturn {
  const router = useRouter();
  const pathname = usePathname();
  const [run, setRun] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [steps, setSteps] = useState<JoyrideStep[]>([]);
  const [isActive, setIsActive] = useState(false);
  const isNavigating = useRef(false);
  const lastOverallStepRef = useRef(0);
  const completedRef = useRef(false);

  const ctx = useOptionalTourStatus();
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  const fetchModuleStatus = useCallback(async () => {
    try {
      const res = await fetch(`/api/tour/status?moduleId=${moduleId}`);
      if (!res.ok) return { completed: true, currentStep: 0 };
      return res.json() as Promise<{ completed: boolean; currentStep: number }>;
    } catch {
      console.warn("[useModuleTour] Failed to load module tour status", {
        moduleId,
      });
      return { completed: true, currentStep: 0 };
    }
  }, [moduleId]);

  const postModuleProgress = useCallback(
    async (step: number) => {
      try {
        await fetch("/api/tour/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ step, moduleId }),
        });
      } catch {
        console.warn("[useModuleTour] Failed to save module tour progress", {
          moduleId,
          step,
        });
      }
    },
    [moduleId],
  );

  const postModuleComplete = useCallback(async () => {
    try {
      await fetch("/api/tour/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleId }),
      });
    } catch {
      console.warn("[useModuleTour] Failed to complete module tour", {
        moduleId,
      });
    }
  }, [moduleId]);

  // Clear navigation guard when pathname changes
  useEffect(() => {
    isNavigating.current = false;
  }, [pathname]);

  // Compute tour configuration (stable for a given moduleId)
  const config = useMemo(
    () => (enabled ? getModuleTourConfig(moduleId) : null),
    [enabled, moduleId],
  );
  const allSteps = useMemo(() => config?.steps ?? [], [config]);

  // Determine which steps belong on the current page
  const stepsForPage = useMemo(() => {
    return allSteps.map((step, idx) => {
      const stepRoute = step.route ?? (config?.route ?? "");
      return { step, originalIndex: idx, belongs: stepRoute === pathname };
    });
  }, [allSteps, config?.route, pathname]);

  const visibleSteps = useMemo(
    () => stepsForPage.filter((s) => s.belongs),
    [stepsForPage],
  );

  // Find the first visible step that has an element selector
  const firstElementSelector: string | undefined = visibleSteps[0]?.step.element;
  const domSelectors = firstElementSelector ? [firstElementSelector] : [];
  const needsDomWait = domSelectors.length > 0;
  const domReadyEnabled = enabled && visibleSteps.length > 0 && needsDomWait;

  const { ready: domReady } = useDomReady(domSelectors, {
    enabled: domReadyEnabled,
  });
  // Steps without element selectors (centered popovers) don't need DOM gating
  const effectiveDomReady = needsDomWait ? domReady : true;

  const remindLater = useCallback(async () => {
    const step = lastOverallStepRef.current;
    if (step > 0) {
      await postModuleProgress(step);
    }
    setRun(false);
    setIsActive(false);
    onDismissed?.();
  }, [postModuleProgress, onDismissed]);

  useEffect(() => {
    if (!enabled || !pathname || !effectiveDomReady) return;
    if (completedRef.current) return;

    if (!config) return;

    // Short-circuit: if the cached status (SSR-seeded via TourStatusProvider)
    // says the module tour is already completed, never even start. Avoids
    // the unnecessary network round-trip + Joyride boot on every navigation
    // for users who already finished the tour.
    const cached = ctxRef.current?.modules[moduleId];
    if (cached?.completed) {
      completedRef.current = true;
      return;
    }

    // If no step of this tour targets the current pathname AND we already
    // know (from the seeded context) that the module isn't on its first
    // step, there's nothing to render here. Bail before fetching status.
    if (visibleSteps.length === 0 && cached && cached.currentStep > 0) {
      const nextStep = allSteps[cached.currentStep];
      const nextRoute = nextStep?.route ?? config.route;
      if (!nextRoute || nextRoute === pathname) return;
      // Don't auto-navigate from an unrelated page — only the explicit
      // tutorial-resume button should jump routes. Just sit idle.
      return;
    }

    let cancelled = false;

    const initializeTour = async () => {
      let status: { completed: boolean; currentStep: number };
      const currentCtx = ctxRef.current;
      if (currentCtx?.modules[moduleId]) {
        status = currentCtx.modules[moduleId];
      } else {
        status = await fetchModuleStatus();
      }
      if (cancelled || status.completed) return;

      const currentStepIndex = status.currentStep || 0;

      if (currentStepIndex >= allSteps.length) {
        await postModuleComplete();
        return;
      }

      const localStepsForPage = allSteps.map((step, idx) => {
        const stepRoute = step.route ?? config.route;
        return { step, originalIndex: idx, belongs: stepRoute === pathname };
      });

      const currentStepInfo = localStepsForPage[currentStepIndex];
      if (currentStepInfo && !currentStepInfo.belongs) {
        // Dynamic-route step ([id] segments) can't run here. Auto-advance
        // past it so the tour doesn't stall on a route the user can't
        // currently land on. Same recursion as before.
        const targetRoute = currentStepInfo.step.route ?? config.route;
        if (/\[.*?\]/.test(targetRoute)) {
          const nextIndex = currentStepIndex + 1;
          void postModuleProgress(nextIndex);
          ctxRef.current?.setOptimistic({
            modules: { [moduleId]: { completed: false, currentStep: nextIndex } },
          });
          if (nextIndex < allSteps.length) {
            void initializeTour();
          } else {
            completedRef.current = true;
            ctxRef.current?.setOptimistic({
              modules: { [moduleId]: { completed: true, currentStep: 0 } },
            });
            void postModuleComplete();
            onCompleted?.();
          }
          return;
        }
        // The pending step lives on a different page. Do NOT yank the
        // user back — they navigated here on purpose. The original
        // `router.push(targetRoute)` hijacked tab clicks (e.g. clicking
        // "New" while currentStep was on /overview snapped you back to
        // /overview). Sit idle; let the explicit "Resume tutorial"
        // button (StartTutorialButton) do the jump.
        return;
      }

      const localVisibleSteps = localStepsForPage.filter((s) => s.belongs);
      if (localVisibleSteps.length === 0) return;

      const localStartIndex = localVisibleSteps.findIndex(
        (s) => s.originalIndex >= currentStepIndex,
      );
      const startIndex = localStartIndex === -1 ? 0 : localStartIndex;

      const { convertToJoyrideSteps } = await import("./tour-types");
      const joyrideSteps = convertToJoyrideSteps(
        localVisibleSteps.map(({ step }) => step),
      );
      setSteps(joyrideSteps);
      setStepIndex(startIndex);
      setIsActive(true);
      setRun(true);
    };

    initializeTour();

    return () => {
      cancelled = true;
      setRun(false);
      setIsActive(false);
    };
  }, [
    enabled,
    moduleId,
    pathname,
    router,
    fetchModuleStatus,
    postModuleProgress,
    postModuleComplete,
    onCompleted,
    onDismissed,
    effectiveDomReady,
    config,
    allSteps,
    visibleSteps.length,
  ]);

  const onEvent: EventHandler = useCallback(
    (data) => {
      const { action, index, status, type } = data;

      if (
        type === "tour:end" ||
        status === STATUS.FINISHED ||
        status === STATUS.SKIPPED
      ) {
        setRun(false);
        setIsActive(false);
        if (status === STATUS.FINISHED && !completedRef.current) {
          completedRef.current = true;
          ctxRef.current?.setOptimistic({
            modules: { [moduleId]: { completed: true, currentStep: 0 } },
          });
          void postModuleComplete().then(() => {
            onCompleted?.();
          });
        } else {
          onDismissed?.();
        }
      } else if (action === ACTIONS.CLOSE) {
        // Don't close — trigger exit guard instead. The wrapper's modal
        // will call remindLater() if the user chooses to pause.
        onExitRequested?.();
      } else if (type === EVENTS.TARGET_NOT_FOUND || type === EVENTS.ERROR) {
        console.warn("[useModuleTour] Joyride could not render step", {
          moduleId,
          index,
          type,
        });
        const visibleStep = visibleSteps[index];
        if (!visibleStep) return;
        const isLastVisibleStep = index >= visibleSteps.length - 1;
        if (isLastVisibleStep) {
          lastOverallStepRef.current = visibleStep.originalIndex + 1;
          setRun(false);
          const nextIndex = visibleStep.originalIndex + 1;
          const nextStep = allSteps[nextIndex];
          const nextRoute = nextStep?.route ?? config?.route;
          if (nextRoute && nextRoute !== pathname && !/\[.*?\]/.test(nextRoute)) {
            void postModuleProgress(nextIndex);
            router.push(nextRoute);
          } else if (nextIndex >= allSteps.length) {
            void postModuleComplete().then(() => onCompleted?.());
          }
        } else {
          setStepIndex(index + 1);
        }
      } else if (action === ACTIONS.NEXT && type === "step:after") {
        const visibleStep = visibleSteps[index];
        if (!visibleStep) return;
        const originalIndex = visibleStep.originalIndex;
        const isLastVisibleStep = index === visibleSteps.length - 1;
        const isLastOverallStep = originalIndex === allSteps.length - 1;

        lastOverallStepRef.current = originalIndex + 1;

        if (isLastOverallStep) {
          completedRef.current = true;
          ctxRef.current?.setOptimistic({
            modules: { [moduleId]: { completed: true, currentStep: 0 } },
          });
          setRun(false);
          setIsActive(false);
          void postModuleComplete().then(() => {
            onCompleted?.();
          });
          return;
        }

        if (isLastVisibleStep) {
          // Need to navigate to the next page
          let nextIndex = originalIndex + 1;
          // Skip steps with unresolved dynamic segments
          while (nextIndex < allSteps.length) {
            const step = allSteps[nextIndex];
            const route = step?.route ?? config?.route;
            if (route && /\[.*?\]/.test(route)) {
              nextIndex++;
              continue;
            }
            break;
          }
          if (nextIndex >= allSteps.length) {
            completedRef.current = true;
            setRun(false);
            setIsActive(false);
            void postModuleComplete().then(() => {
              onCompleted?.();
            });
            return;
          }
          const nextStep = allSteps[nextIndex];
          const nextRoute = nextStep?.route ?? config?.route;
          if (nextRoute && nextRoute !== pathname) {
            setRun(false);
            void postModuleProgress(nextIndex);
            ctxRef.current?.setOptimistic({
              modules: { [moduleId]: { completed: false, currentStep: nextIndex } },
            });
            if (!isNavigating.current) {
              isNavigating.current = true;
              router.push(nextRoute);
            }
            return;
          }
        }

        // Persist progress incrementally so dismissals between steps are recoverable
        void postModuleProgress(originalIndex + 1);
        setStepIndex(index + 1);
      } else if (action === ACTIONS.PREV && type === "step:after") {
        setStepIndex(index - 1);
      } else if (type === "step:before") {
        const originalIndex = visibleSteps[index]?.originalIndex ?? 0;
        lastOverallStepRef.current = originalIndex;
        const liveRegion = document.getElementById("module-tour-live-region");
        if (liveRegion) {
          liveRegion.textContent = `${config?.moduleId ?? moduleId} tour: step ${originalIndex + 1} of ${allSteps.length}`;
        }
      }
    },
    [
      visibleSteps,
      allSteps,
      moduleId,
      config,
      pathname,
      router,
      postModuleProgress,
      postModuleComplete,
      onExitRequested,
      onCompleted,
      onDismissed,
    ],
  );

  return { run, stepIndex, steps, onEvent, isActive, remindLater };
}
