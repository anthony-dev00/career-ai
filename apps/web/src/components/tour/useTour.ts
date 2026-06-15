"use client";

import { useCallback, useEffect, useState } from "react";
import { ACTIONS, STATUS, type EventHandler } from "react-joyride";
import type { JoyrideStep } from "./tour-types";

interface UseTourOptions {
  enabled: boolean;
  onCompleted?: () => void;
  onDismissed?: () => void;
  /** Called when the user clicks X (before exit guard). */
  onExitRequested?: () => void;
}

const MOBILE_BREAKPOINT = 768;
const TOUR_START_DELAY_MS = 500;

async function completeTour(): Promise<void> {
  try {
    await fetch("/api/tour/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    // Silently fail — tour completion is best-effort
  }
}

export function useTour({
  onCompleted,
  onDismissed,
  onExitRequested,
  enabled,
}: UseTourOptions) {
  const [run, setRun] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [steps, setSteps] = useState<JoyrideStep[]>([]);
  const [isMobile, setIsMobile] = useState<boolean | null>(null);

  useEffect(() => {
    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
  }, []);

  const startTour = useCallback(async () => {
    if (!enabled || isMobile) return;

    const [{ TOUR_STEPS }, { convertToJoyrideSteps }] = await Promise.all([
      import("@/lib/tour/steps"),
      import("./tour-types"),
    ]);

    const joyrideSteps = convertToJoyrideSteps(TOUR_STEPS);
    setSteps(joyrideSteps);
    setStepIndex(0);
    setRun(true);
  }, [enabled, isMobile]);

  const onEvent: EventHandler = useCallback(
    (data) => {
      const { action, index, status, type } = data;

      if (
        type === "tour:end" ||
        status === STATUS.FINISHED ||
        status === STATUS.SKIPPED
      ) {
        setRun(false);
        if (status === STATUS.FINISHED) {
          void completeTour();
          onCompleted?.();
        } else {
          onDismissed?.();
        }
      } else if (action === ACTIONS.CLOSE) {
        // Don't close — trigger exit guard instead
        onExitRequested?.();
      } else if (action === ACTIONS.NEXT && type === "step:after") {
        setStepIndex(index + 1);
        const liveRegion = document.getElementById("tour-live-region");
        if (liveRegion && steps.length > 0) {
          liveRegion.textContent = `Tour step ${index + 2} of ${steps.length}`;
        }
      } else if (action === ACTIONS.PREV && type === "step:after") {
        setStepIndex(index - 1);
        const liveRegion = document.getElementById("tour-live-region");
        if (liveRegion && steps.length > 0) {
          liveRegion.textContent = `Tour step ${index} of ${steps.length}`;
        }
      } else if (type === "step:before" && steps.length > 0) {
        const liveRegion = document.getElementById("tour-live-region");
        if (liveRegion) {
          liveRegion.textContent = `Tour step ${index + 1} of ${steps.length}`;
        }
      }
    },
    [onCompleted, onDismissed, onExitRequested, steps.length],
  );

  useEffect(() => {
    if (enabled && isMobile === false) {
      const timer = setTimeout(startTour, TOUR_START_DELAY_MS);
      return () => {
        clearTimeout(timer);
        setRun(false);
      };
    }
  }, [enabled, isMobile, startTour]);

  const remindLater = useCallback(() => {
    setRun(false);
    onDismissed?.();
  }, [onDismissed]);

  return { run, stepIndex, steps, onEvent, isMobile, remindLater };
}
