"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import { usePageTour } from "./usePageTour";
import { getTourGroupByPath } from "@/lib/tour/page-steps";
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

export interface PageTourWrapperProps {
  enabled?: boolean;
  onCompleted?: () => void;
  onDismissed?: () => void;
}

export function PageTourWrapper({
  enabled = false,
  onCompleted,
  onDismissed,
}: PageTourWrapperProps) {
  const pathname = usePathname();
  const group = pathname ? getTourGroupByPath(pathname) : undefined;
  const [exitGuardOpen, setExitGuardOpen] = useState(false);

  const { run, stepIndex, steps, onEvent, remindLater } = usePageTour({
    group,
    enabled: enabled && !!group,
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
      <div
        id="page-tour-live-region"
        aria-live="polite"
        className="sr-only"
      />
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
