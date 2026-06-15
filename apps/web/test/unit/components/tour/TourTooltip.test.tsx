// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TooltipRenderProps } from "@/components/tour/tour-types";
import { TourTooltip } from "@/components/tour/TourTooltip";

function makeProps(
  overrides: Partial<TooltipRenderProps> = {},
): TooltipRenderProps {
  return {
    backProps: {
      "aria-label": "Back",
      "data-action": "back",
      onClick: vi.fn(),
      role: "button",
      title: "Back",
    },
    closeProps: {
      "aria-label": "Close",
      "data-action": "close",
      onClick: vi.fn(),
      role: "button",
      title: "Close",
    },
    continuous: true,
    controls: {} as TooltipRenderProps["controls"],
    index: 1,
    isLastStep: false,
    primaryProps: {
      "aria-label": "Next",
      "data-action": "primary",
      onClick: vi.fn(),
      role: "button",
      title: "Next",
    },
    size: 4,
    skipProps: {
      "aria-label": "Skip",
      "data-action": "skip",
      onClick: vi.fn(),
      role: "button",
      title: "Skip",
    },
    step: {
      content: "This area shows your next best action.",
      data: {
        action: "Open the recommended activity.",
        description: "This area shows your next best action.",
        outcome: "You keep moving without guessing what to do next.",
      },
      target: "body",
      title: "Your Dashboard",
    } as TooltipRenderProps["step"],
    tooltipProps: {
      "aria-modal": true,
      role: "dialog",
    },
    ...overrides,
  };
}

describe("TourTooltip", () => {
  it("renders progress, useful guidance, and outcome text", () => {
    render(<TourTooltip {...makeProps()} />);

    expect(screen.getByTestId("tour-tooltip")).toBeInTheDocument();
    expect(screen.getByTestId("tour-tooltip")).toHaveClass(
      "max-h-[calc(100vh-40px)]",
    );
    expect(screen.getByText("Step 2 of 4")).toBeInTheDocument();
    expect(screen.getByText("Your Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Try this")).toBeInTheDocument();
    expect(screen.getByText("Open the recommended activity.")).toBeInTheDocument();
    expect(
      screen.getByText("You keep moving without guessing what to do next."),
    ).toBeInTheDocument();
  });

  it("routes button clicks through Joyride props", async () => {
    const props = makeProps();
    const user = userEvent.setup();
    render(<TourTooltip {...props} />);

    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(props.primaryProps.onClick).toHaveBeenCalledTimes(1);
  });
});
