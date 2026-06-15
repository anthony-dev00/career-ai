// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";

globalThis.React = React;

const TEST_STEPS = [
  { element: "[data-tour='sidebar']", popover: { title: "Nav", description: "Desc" } },
  { popover: { title: "Info", description: "Info desc" } },
];

vi.mock("@/lib/tour/steps", () => ({
  TOUR_STEPS: TEST_STEPS,
}));

vi.mock("react-joyride", () => {
  const MockJoyride = vi.fn(() => null);
  (globalThis as any).__mockJoyride__ = MockJoyride;
  return {
    __esModule: true,
    default: MockJoyride,
    Joyride: MockJoyride,
    ACTIONS: { NEXT: "next", PREV: "prev", CLOSE: "close", SKIP: "skip" },
    EVENTS: { TARGET_NOT_FOUND: "error:target_not_found", ERROR: "error" },
    STATUS: { RUNNING: "running", FINISHED: "finished", SKIPPED: "skipped" },
  };
});

vi.mock("next/dynamic", () => ({
  default: vi.fn(() => {
    return function DynamicComponent(props: any) {
      const mock = (globalThis as any).__mockJoyride__;
      if (mock) mock(props);
      return null;
    };
  }),
}));

vi.mock("@/components/tour/TourTooltip", () => ({
  TourTooltip: () => null,
}));

const mockFetch = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  mockFetch.mockResolvedValue(
    new Response(JSON.stringify({ success: true }), { status: 200 }),
  );
  vi.stubGlobal("fetch", mockFetch);

  // Default desktop viewport
  Object.defineProperty(window, "innerWidth", {
    writable: true,
    configurable: true,
    value: 1024,
  });

  // Default no reduced motion
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function getLastJoyrideProps(): Record<string, any> | null {
  const mock = (globalThis as any).__mockJoyride__;
  if (!mock) return null;
  const calls = mock.mock.calls;
  if (calls.length === 0) return null;
  return calls[calls.length - 1][0];
}

describe("ProductTour", () => {
  it("renders live region but does not start tour when enabled=false", async () => {
    const { ProductTour } = await import("@/components/tour/ProductTour");
    render(<ProductTour enabled={false} />);

    expect(document.getElementById("tour-live-region")).toBeInTheDocument();
    expect(screen.queryByTestId("tour-exit-guard")).not.toBeInTheDocument();
  });

  it("skips tour initialization when window.innerWidth < 768", async () => {
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 375,
    });

    const { ProductTour } = await import("@/components/tour/ProductTour");
    render(<ProductTour enabled={true} />);

    await act(async () => {
      vi.advanceTimersByTime(600);
    });

    expect(document.getElementById("tour-live-region")).not.toBeInTheDocument();
    expect(screen.queryByTestId("tour-exit-guard")).not.toBeInTheDocument();
  });

  it("starts tour after delay when enabled=true on desktop", async () => {
    const { ProductTour } = await import("@/components/tour/ProductTour");
    render(<ProductTour enabled={true} />);

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    await waitFor(() => {
      const props = getLastJoyrideProps();
      expect(props).not.toBeNull();
      expect(props?.run).toBe(true);
    });

    const props = getLastJoyrideProps();
    expect(props?.stepIndex).toBe(0);
    expect(props?.continuous).toBe(true);
    expect(props?.options).toMatchObject({
      zIndex: 10000,
      overlayClickAction: false,
      scrollOffset: 96,
    });
    expect(props?.scrollToFirstStep).toBe(true);
    expect(props?.floatingOptions).toMatchObject({
      flipOptions: { padding: 20 },
      shiftOptions: { padding: 20 },
      strategy: "fixed",
    });
    expect(props?.tooltipComponent).toBeDefined();
  });

  it("works normally when prefers-reduced-motion is active", async () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    const { ProductTour } = await import("@/components/tour/ProductTour");
    render(<ProductTour enabled={true} />);

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    await waitFor(() => {
      const props = getLastJoyrideProps();
      expect(props).not.toBeNull();
      expect(props?.run).toBe(true);
    });
  });

  it("calls onDismissed when CLOSE action triggers TourExitGuard and user clicks Remind me later", async () => {
    const onDismissed = vi.fn();
    const { ProductTour } = await import("@/components/tour/ProductTour");
    render(<ProductTour enabled={true} onDismissed={onDismissed} />);

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    await waitFor(() => {
      expect(getLastJoyrideProps()).not.toBeNull();
    });

    const { ACTIONS } = require("react-joyride");
    const props = getLastJoyrideProps()!;

    act(() => {
      props.onEvent({ action: ACTIONS.CLOSE, index: 0, type: "step:after" });
    });

    expect(screen.getByTestId("tour-exit-guard")).toBeInTheDocument();

    act(() => {
      screen.getByTestId("tour-exit-remind").click();
    });

    await waitFor(() => {
      expect(screen.queryByTestId("tour-exit-guard")).not.toBeInTheDocument();
    });

    expect(onDismissed).toHaveBeenCalledTimes(1);
    expect(getLastJoyrideProps()?.run).toBe(false);
  });

  it("dismisses exit guard and keeps tour running when Continue Tour is clicked", async () => {
    const { ProductTour } = await import("@/components/tour/ProductTour");
    render(<ProductTour enabled={true} />);

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    await waitFor(() => {
      expect(getLastJoyrideProps()).not.toBeNull();
    });

    const { ACTIONS } = require("react-joyride");
    const props = getLastJoyrideProps()!;

    act(() => {
      props.onEvent({ action: ACTIONS.CLOSE, index: 0, type: "step:after" });
    });

    expect(screen.getByTestId("tour-exit-guard")).toBeInTheDocument();

    act(() => {
      screen.getByTestId("tour-exit-continue").click();
    });

    await waitFor(() => {
      expect(screen.queryByTestId("tour-exit-guard")).not.toBeInTheDocument();
    });

    expect(getLastJoyrideProps()?.run).toBe(true);
  });

  it("calls onCompleted and POSTs to /api/tour/complete when FINISHED status is received", async () => {
    const onCompleted = vi.fn();
    const { ProductTour } = await import("@/components/tour/ProductTour");
    render(<ProductTour enabled={true} onCompleted={onCompleted} />);

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    await waitFor(() => {
      expect(getLastJoyrideProps()).not.toBeNull();
    });

    const { STATUS } = require("react-joyride");
    const props = getLastJoyrideProps()!;

    act(() => {
      props.onEvent({
        status: STATUS.FINISHED,
        index: 1,
        type: "tour:end",
        action: "next",
      });
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/tour/complete",
        expect.objectContaining({ method: "POST" }),
      );
    });

    expect(onCompleted).toHaveBeenCalledTimes(1);
    expect(getLastJoyrideProps()?.run).toBe(false);
  });

  it("calls onDismissed when SKIPPED status is received", async () => {
    const onDismissed = vi.fn();
    const { ProductTour } = await import("@/components/tour/ProductTour");
    render(<ProductTour enabled={true} onDismissed={onDismissed} />);

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    await waitFor(() => {
      expect(getLastJoyrideProps()).not.toBeNull();
    });

    const { STATUS } = require("react-joyride");
    const props = getLastJoyrideProps()!;

    act(() => {
      props.onEvent({
        status: STATUS.SKIPPED,
        index: 0,
        type: "tour:end",
        action: "skip",
      });
    });

    expect(onDismissed).toHaveBeenCalledTimes(1);
    expect(mockFetch).not.toHaveBeenCalled();
    expect(getLastJoyrideProps()?.run).toBe(false);
  });

  it("announces step changes to screen readers via live region", async () => {
    const { ProductTour } = await import("@/components/tour/ProductTour");
    render(<ProductTour enabled={true} />);

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    await waitFor(() => {
      expect(getLastJoyrideProps()).not.toBeNull();
    });

    const { ACTIONS } = require("react-joyride");
    const props = getLastJoyrideProps()!;

    const liveRegion = document.getElementById("tour-live-region");
    expect(liveRegion).toBeInTheDocument();

    // step:before announces current step
    act(() => {
      props.onEvent({ action: ACTIONS.NEXT, index: 0, type: "step:before" });
    });
    expect(liveRegion?.textContent).toBe("Tour step 1 of 2");

    // NEXT step:after announces next step
    act(() => {
      props.onEvent({ action: ACTIONS.NEXT, index: 0, type: "step:after" });
    });
    expect(liveRegion?.textContent).toBe("Tour step 2 of 2");

    // PREV step:after announces previous step
    act(() => {
      props.onEvent({ action: ACTIONS.PREV, index: 1, type: "step:after" });
    });
    expect(liveRegion?.textContent).toBe("Tour step 1 of 2");
  });
});
