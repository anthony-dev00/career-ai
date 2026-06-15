// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TourExitGuard } from "@/components/tour/TourExitGuard";

globalThis.React = React;

describe("<TourExitGuard />", () => {
  it("renders headline and body when open", () => {
    render(
      <TourExitGuard
        open
        onContinue={vi.fn()}
        onRemindLater={vi.fn()}
      />,
    );
    expect(
      screen.getByText(/your guided tour isn't finished/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/finish the tour to make sure/i),
    ).toBeInTheDocument();
  });

  it("invokes onContinue when Continue Tour clicked", () => {
    const onContinue = vi.fn();
    render(
      <TourExitGuard
        open
        onContinue={onContinue}
        onRemindLater={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /continue tour/i }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("invokes onRemindLater when Remind me later clicked", () => {
    const onRemindLater = vi.fn();
    render(
      <TourExitGuard
        open
        onContinue={vi.fn()}
        onRemindLater={onRemindLater}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /remind me later/i }));
    expect(onRemindLater).toHaveBeenCalledTimes(1);
  });

  it("renders nothing when open=false", () => {
    const { container } = render(
      <TourExitGuard
        open={false}
        onContinue={vi.fn()}
        onRemindLater={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
