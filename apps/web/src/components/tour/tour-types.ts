import type { ReactNode } from "react";
import type { Step as JoyrideStep } from "react-joyride";

export interface TourStepContent {
  description: string;
  action?: string;
  outcome?: string;
}

export interface TourStep {
  element?: string;
  popover: {
    title: string;
    description: string;
    action?: string;
    outcome?: string;
    side?: "top" | "right" | "bottom" | "left" | "over";
    align?: "start" | "center" | "end";
  };
}

export interface ProductTourProps {
  enabled: boolean;
  onCompleted?: () => void;
  onDismissed?: () => void;
}

export type { Step as JoyrideStep, EventHandler, TooltipRenderProps } from "react-joyride";

/**
 * Convert Thorne TourStep definitions to react-joyride Step shape.
 * Steps without an `element` become centered (placement: "center").
 */
export function convertToJoyrideSteps(steps: TourStep[]): JoyrideStep[] {
  return steps.map((step) => {
    let placement: "auto" | "center" | "top" | "top-start" | "top-end" | "bottom" | "bottom-start" | "bottom-end" | "left" | "left-start" | "left-end" | "right" | "right-start" | "right-end";
    if (step.popover.side === "over" || !step.popover.side) {
      placement = "center";
    } else if (step.popover.align && step.popover.align !== "center") {
      placement = `${step.popover.side}-${step.popover.align}`;
    } else {
      placement = step.popover.side;
    }

    return {
      target: step.element ?? "body",
      title: step.popover.title,
      content: step.popover.description as ReactNode,
      data: {
        description: step.popover.description,
        action: step.popover.action,
        outcome: step.popover.outcome,
      } satisfies TourStepContent,
      placement,
      skipBeacon: true,
    };
  });
}
