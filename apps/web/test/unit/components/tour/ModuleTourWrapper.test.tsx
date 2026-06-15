// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

globalThis.React = React;

const mockRemindLater = vi.fn(() => Promise.resolve());
const mockUseModuleTour = vi.fn(() => ({
  isActive: false,
  remindLater: mockRemindLater,
}));

vi.mock("@/components/tour/useModuleTour", () => ({
  useModuleTour: (...args: unknown[]) => mockUseModuleTour(...args),
}));

vi.mock("next/dynamic", () => ({
  default: () => () => null,
}));

vi.mock("react-joyride", () => ({
  Joyride: () => null,
  ACTIONS: { NEXT: "next", PREV: "prev", CLOSE: "close", SKIP: "skip" },
  STATUS: { RUNNING: "running", FINISHED: "finished", SKIPPED: "skipped" },
}));

vi.mock("@/components/tour/TourTooltip", () => ({
  TourTooltip: () => null,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ModuleTourWrapper", () => {
  it("renders live region when tour is active", async () => {
    mockUseModuleTour.mockReturnValue({ isActive: true, remindLater: mockRemindLater });

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    render(<ModuleTourWrapper moduleId="interview" enabled={true} />);
    expect(document.getElementById("module-tour-live-region")).toBeInTheDocument();
  });

  it("does not render live region when tour is inactive", async () => {
    mockUseModuleTour.mockReturnValue({ isActive: false, remindLater: mockRemindLater });

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    render(<ModuleTourWrapper moduleId="interview" enabled={true} />);
    expect(document.getElementById("module-tour-live-region")).not.toBeInTheDocument();
  });

  it("passes moduleId and enabled to useModuleTour", async () => {
    mockUseModuleTour.mockReturnValue({ isActive: false, remindLater: mockRemindLater });

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    render(<ModuleTourWrapper moduleId="interview" enabled={true} />);

    expect(mockUseModuleTour).toHaveBeenCalledWith(
      expect.objectContaining({
        moduleId: "interview",
        enabled: true,
      }),
    );
  });

  it("passes onExitRequested callback to useModuleTour", async () => {
    mockUseModuleTour.mockReturnValue({ isActive: false, remindLater: mockRemindLater });

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    render(<ModuleTourWrapper moduleId="interview" enabled={true} />);

    expect(mockUseModuleTour).toHaveBeenCalledWith(
      expect.objectContaining({
        onExitRequested: expect.any(Function),
      }),
    );
  });

  it("passes onCompleted and onDismissed callbacks to useModuleTour", async () => {
    mockUseModuleTour.mockReturnValue({ isActive: false, remindLater: mockRemindLater });

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    const onCompleted = vi.fn();
    const onDismissed = vi.fn();
    render(<ModuleTourWrapper moduleId="interview" enabled={true} onCompleted={onCompleted} onDismissed={onDismissed} />);

    expect(mockUseModuleTour).toHaveBeenCalledWith(
      expect.objectContaining({
        onCompleted,
        onDismissed,
      }),
    );
  });

  it("renders TourExitGuard when exit is requested", async () => {
    let exitRequestedCallback: (() => void) | undefined;
    mockUseModuleTour.mockImplementation((opts: any) => {
      exitRequestedCallback = opts.onExitRequested;
      return { isActive: true, remindLater: mockRemindLater };
    });

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    render(<ModuleTourWrapper moduleId="interview" enabled={true} />);

    // Initially no exit guard
    expect(screen.queryByTestId("tour-exit-guard")).not.toBeInTheDocument();

    // Trigger the exit request (simulating close click routed through withExitGuard)
    act(() => {
      exitRequestedCallback!();
    });

    expect(screen.getByTestId("tour-exit-guard")).toBeInTheDocument();
  });

  it("calls remindLater when Remind me later is clicked in exit guard", async () => {
    let exitRequestedCallback: (() => void) | undefined;
    mockUseModuleTour.mockImplementation((opts: any) => {
      exitRequestedCallback = opts.onExitRequested;
      return { isActive: true, remindLater: mockRemindLater };
    });

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    render(<ModuleTourWrapper moduleId="interview" enabled={true} />);

    act(() => {
      exitRequestedCallback!();
    });

    expect(screen.getByTestId("tour-exit-guard")).toBeInTheDocument();

    await act(async () => {
      await userEvent.click(screen.getByTestId("tour-exit-remind"));
    });

    expect(mockRemindLater).toHaveBeenCalledTimes(1);
  });

  it("closes exit guard without calling remindLater when Continue Tour is clicked", async () => {
    let exitRequestedCallback: (() => void) | undefined;
    mockUseModuleTour.mockImplementation((opts: any) => {
      exitRequestedCallback = opts.onExitRequested;
      return { isActive: true, remindLater: mockRemindLater };
    });

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    render(<ModuleTourWrapper moduleId="interview" enabled={true} />);

    act(() => {
      exitRequestedCallback!();
    });

    expect(screen.getByTestId("tour-exit-guard")).toBeInTheDocument();

    await act(async () => {
      await userEvent.click(screen.getByTestId("tour-exit-continue"));
    });

    expect(mockRemindLater).not.toHaveBeenCalled();
    expect(screen.queryByTestId("tour-exit-guard")).not.toBeInTheDocument();
  });
});
