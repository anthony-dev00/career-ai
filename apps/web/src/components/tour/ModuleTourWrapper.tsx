"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useModuleTour } from "./useModuleTour";
import { TourExitGuard } from "./TourExitGuard";
import {
  TOUR_FLOATING_OPTIONS,
  TOUR_JOYRIDE_OPTIONS,
  TOUR_JOYRIDE_STYLES,
  TOUR_TOOLTIP_COMPONENT,
} from "./tour-joyride-config";

const Joyride = dynamic(
  () => import("react-joyride").then((mod) => mod.Joyride),
  { ssr: false },
);

export interface ModuleTourWrapperProps {
  moduleId: string;
  enabled: boolean;
  onCompleted?: () => void;
  onDismissed?: () => void;
}

export function ModuleTourWrapper({
  moduleId,
  enabled,
  onCompleted,
  onDismissed,
}: ModuleTourWrapperProps) {
  const [exitGuardOpen, setExitGuardOpen] = useState(false);

  const { run, stepIndex, steps, onEvent, isActive, remindLater } =
    useModuleTour({
      moduleId,
      enabled,
      onCompleted,
      onDismissed,
      onExitRequested: () => setExitGuardOpen(true),
    });

  return (
    <>
      <Joyride
        run={run}
        stepIndex={stepIndex}
        steps={steps}
        onEvent={onEvent}
        continuous
        floatingOptions={TOUR_FLOATING_OPTIONS}
        options={TOUR_JOYRIDE_OPTIONS}
        scrollToFirstStep
        styles={TOUR_JOYRIDE_STYLES}
        tooltipComponent={TOUR_TOOLTIP_COMPONENT}
      />
      {isActive && (
        <div
          id="module-tour-live-region"
          aria-live="polite"
          className="sr-only"
        />
      )}
      <TourExitGuard
        open={exitGuardOpen}
        onContinue={() => setExitGuardOpen(false)}
        onRemindLater={() => {
          setExitGuardOpen(false);
          remindLater();
        }}
      />
    </>
  );
}
