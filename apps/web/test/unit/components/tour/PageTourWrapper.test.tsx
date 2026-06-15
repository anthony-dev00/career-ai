// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";

globalThis.React = React;

// ---- Shared capture for Joyride props ------------------------------------
let capturedJoyrideProps: any = null;
let JoyrideMock: any = null;

vi.mock("react-joyride", () => {
  const React = require("react");
  JoyrideMock = (props: any) => {
    capturedJoyrideProps = props;
    return null;
  };
  return {
    Joyride: JoyrideMock,
    ACTIONS: { NEXT: "next", PREV: "prev", CLOSE: "close", SKIP: "skip" },
    EVENTS: { TARGET_NOT_FOUND: "error:target_not_found", ERROR: "error" },
    STATUS: { RUNNING: "running", FINISHED: "finished", SKIPPED: "skipped" },
  };
});

vi.mock("next/dynamic", () => {
  const React = require("react");
  return {
    default: () => {
      return (props: any) => {
        if (!JoyrideMock) return null;
        return React.createElement(JoyrideMock, props);
      };
    },
  };
});

vi.mock("@/components/tour/TourTooltip", () => ({
  TourTooltip: () => null,
}));

const mockUsePathname = vi.fn();
const mockRouterPush = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => ({ push: mockRouterPush }),
}));

const mockFetch = vi.fn();

// Mock useDomReady to return ready immediately with stable references
const READY_RESULT = { ready: true, timedOut: false, missing: [] };
const NOT_READY_RESULT = { ready: false, timedOut: false, missing: [] };

vi.mock("@/components/tour/useDomReady", () => ({
  useDomReady: (_selectors: string[], opts?: { enabled?: boolean }) => {
    if (opts && opts.enabled === false) {
      return NOT_READY_RESULT;
    }
    return READY_RESULT;
  },
}));

vi.mock("@/components/tour/tour-types", () => ({
  convertToJoyrideSteps: (steps: any[]) =>
    steps.map((step: any) => ({
      target: step.element ?? "body",
      title: step.popover.title,
      content: step.popover.description,
      data: {
        description: step.popover.description,
        action: step.popover.action,
        outcome: step.popover.outcome,
      },
      placement: step.popover.side === "over" ? "center" : step.popover.side,
      skipBeacon: true,
    })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  capturedJoyrideProps = null;

  // Default: matchMedia returns false (no reduced motion)
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      media: "",
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });

  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// Helper to render PageTourWrapper inside TourStatusProvider
async function renderWithProvider(
  ui: React.ReactElement,
  initialPage?: { completed: boolean; currentStep: number },
) {
  const { TourStatusProvider } = await import("@/components/tour/TourStatusProvider");
  mockFetch.mockImplementation((url: string) => {
    if (url === "/api/tour/status") {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(initialPage ?? { completed: true, currentStep: 0 }),
      });
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ success: true }),
    });
  });
  return render(<TourStatusProvider initialPage={initialPage}>{ui}</TourStatusProvider>);
}

// ---- Tests --------------------------------------------------------------

describe("PAGE_TOUR_GROUPS configuration", () => {
  it("contains exactly 7 page groups (dashboard + 6 feature pages)", async () => {
    const { PAGE_TOUR_GROUPS } = await import("@/lib/tour/page-steps");
    expect(PAGE_TOUR_GROUPS).toHaveLength(7);
    expect(PAGE_TOUR_GROUPS.map((g) => g.page)).toEqual([
      "/dashboard",
      "/curriculum/browse",
      "/interview/new",
      "/speech/coach",
      "/simulations/new",
      "/cv/new",
      "/cv-builder/new",
    ]);
  });

  it("uses 1-based stepIndex values 1..7", async () => {
    const { PAGE_TOUR_GROUPS } = await import("@/lib/tour/page-steps");
    expect(PAGE_TOUR_GROUPS.map((g) => g.stepIndex)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
  });

  it("keeps every onboarding step descriptive enough to guide a student", async () => {
    const { PAGE_TOUR_GROUPS } = await import("@/lib/tour/page-steps");
    const descriptions = PAGE_TOUR_GROUPS.flatMap((group) =>
      group.steps.map((step) => step.popover.description),
    );

    expect(descriptions).not.toHaveLength(0);
    descriptions.forEach((description) => {
      expect(description.length).toBeGreaterThanOrEqual(140);
    });
  });
});

describe("PageTourWrapper", () => {
  it("does not run the tour when pathname is not part of any tour group", async () => {
    mockUsePathname.mockReturnValue("/account/settings");
    const { PageTourWrapper } = await import("@/components/tour/PageTourWrapper");
    render(<PageTourWrapper enabled={true} />);

    await act(async () => {
      // let effects settle
    });

    expect(capturedJoyrideProps).not.toBeNull();
    expect(capturedJoyrideProps.run).toBe(false);
  });

  it("renders the live region but does not run the tour when enabled=false", async () => {
    mockUsePathname.mockReturnValue("/dashboard");
    const { PageTourWrapper } = await import("@/components/tour/PageTourWrapper");
    await renderWithProvider(
      <PageTourWrapper enabled={false} />,
      { completed: false, currentStep: 1 },
    );

    expect(document.getElementById("page-tour-live-region")).toBeInTheDocument();
    expect(capturedJoyrideProps.run).toBe(false);
  });

  it("does not run the tour when currentStep does not match this page's group", async () => {
    mockUsePathname.mockReturnValue("/dashboard"); // stepIndex 1
    const { PageTourWrapper } = await import("@/components/tour/PageTourWrapper");
    await renderWithProvider(
      <PageTourWrapper enabled={true} />,
      { completed: false, currentStep: 3 }, // step 3 doesn't match dashboard's stepIndex 1
    );

    await act(async () => {
      // let effects settle
    });

    expect(capturedJoyrideProps.run).toBe(false);
  });

  it("does not run the tour when the tour is already completed", async () => {
    mockUsePathname.mockReturnValue("/dashboard");
    const { PageTourWrapper } = await import("@/components/tour/PageTourWrapper");
    await renderWithProvider(
      <PageTourWrapper enabled={true} />,
      { completed: true, currentStep: 0 },
    );

    await act(async () => {
      // let effects settle
    });

    expect(capturedJoyrideProps.run).toBe(false);
  });

  it("renders Joyride when currentStep matches this page's group", async () => {
    mockUsePathname.mockReturnValue("/curriculum/browse"); // stepIndex 2
    const { PageTourWrapper } = await import("@/components/tour/PageTourWrapper");
    await renderWithProvider(
      <PageTourWrapper enabled={true} />,
      { completed: false, currentStep: 2 },
    );

    await waitFor(() => {
      expect(capturedJoyrideProps.run).toBe(true);
    }, { timeout: 3000 });

    expect(capturedJoyrideProps.continuous).toBe(true);
    expect(capturedJoyrideProps.options).toMatchObject({
      zIndex: 10000,
      overlayClickAction: false,
      scrollOffset: 96,
    });
    expect(capturedJoyrideProps.scrollToFirstStep).toBe(true);
    expect(capturedJoyrideProps.floatingOptions).toMatchObject({
      flipOptions: { padding: 20 },
      shiftOptions: { padding: 20 },
      strategy: "fixed",
    });
    expect(capturedJoyrideProps.tooltipComponent).toBeDefined();
    expect(Array.isArray(capturedJoyrideProps.steps)).toBe(true);
    expect(capturedJoyrideProps.steps.length).toBeGreaterThan(0);
  });

  it("POSTs to /api/tour/progress and navigates to next page on last step NEXT", async () => {
    mockUsePathname.mockReturnValue("/dashboard"); // stepIndex 1
    const { PageTourWrapper } = await import("@/components/tour/PageTourWrapper");
    await renderWithProvider(
      <PageTourWrapper enabled={true} />,
      { completed: false, currentStep: 1 },
    );

    await waitFor(() => {
      expect(capturedJoyrideProps.run).toBe(true);
    }, { timeout: 3000 });

    const steps = capturedJoyrideProps.steps;

    act(() => {
      capturedJoyrideProps.onEvent({
        action: "next",
        type: "step:after",
        index: steps.length - 1,
      });
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/tour/progress",
        expect.objectContaining({ method: "POST" }),
      );
    });
    await waitFor(() => {
      expect(mockRouterPush).toHaveBeenCalledWith("/curriculum/browse");
    });
  });

  it("calls /api/tour/complete and routes to /dashboard when finishing the last group", async () => {
    mockUsePathname.mockReturnValue("/cv-builder/new"); // stepIndex 7 (last)
    const { PageTourWrapper } = await import("@/components/tour/PageTourWrapper");
    await renderWithProvider(
      <PageTourWrapper enabled={true} />,
      { completed: false, currentStep: 7 },
    );

    await waitFor(() => {
      expect(capturedJoyrideProps.run).toBe(true);
    }, { timeout: 3000 });

    act(() => {
      capturedJoyrideProps.onEvent({
        status: "finished",
        type: "tour:end",
        index: 0,
        action: "next",
      });
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/tour/complete",
        expect.objectContaining({ method: "POST" }),
      );
    });
    await waitFor(() => {
      expect(mockRouterPush).toHaveBeenCalledWith("/dashboard");
    });
  });

  it("navigates to the previous page when Previous is clicked on the first step", async () => {
    mockUsePathname.mockReturnValue("/curriculum/browse"); // stepIndex 2
    const { PageTourWrapper } = await import("@/components/tour/PageTourWrapper");
    await renderWithProvider(
      <PageTourWrapper enabled={true} />,
      { completed: false, currentStep: 2 },
    );

    await waitFor(() => {
      expect(capturedJoyrideProps.run).toBe(true);
    }, { timeout: 3000 });

    act(() => {
      capturedJoyrideProps.onEvent({
        action: "prev",
        type: "step:after",
        index: 0,
      });
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/tour/progress",
        expect.objectContaining({ method: "POST" }),
      );
    });
    await waitFor(() => {
      expect(mockRouterPush).toHaveBeenCalledWith("/dashboard");
    });
  });

  it("moves to the previous step within the group when PREV is clicked mid-group", async () => {
    mockUsePathname.mockReturnValue("/dashboard");
    const { PageTourWrapper } = await import("@/components/tour/PageTourWrapper");
    await renderWithProvider(
      <PageTourWrapper enabled={true} />,
      { completed: false, currentStep: 1 },
    );

    await waitFor(() => {
      expect(capturedJoyrideProps.run).toBe(true);
    }, { timeout: 3000 });

    act(() => {
      capturedJoyrideProps.onEvent({
        action: "prev",
        type: "step:after",
        index: 1,
      });
    });

    await waitFor(() => {
      expect(capturedJoyrideProps.stepIndex).toBe(0);
    });
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  it("announces the active step into the live region on step:before", async () => {
    mockUsePathname.mockReturnValue("/dashboard");
    const { PageTourWrapper } = await import("@/components/tour/PageTourWrapper");
    await renderWithProvider(
      <PageTourWrapper enabled={true} />,
      { completed: false, currentStep: 1 },
    );

    await waitFor(() => {
      expect(capturedJoyrideProps.run).toBe(true);
    }, { timeout: 3000 });

    const liveRegion = document.getElementById("page-tour-live-region");
    expect(liveRegion).toBeInTheDocument();

    act(() => {
      capturedJoyrideProps.onEvent({
        type: "step:before",
        index: 1,
        action: "next",
      });
    });

    // Dashboard group has 4 steps. Global step 2 of 16 total.
    expect(liveRegion?.textContent).toBe("Dashboard Overview: step 2 of 16");
  });

  it("renders TourExitGuard and opens it when exit is requested via CLOSE action", async () => {
    mockUsePathname.mockReturnValue("/dashboard");
    const { PageTourWrapper } = await import("@/components/tour/PageTourWrapper");
    await renderWithProvider(
      <PageTourWrapper enabled={true} />,
      { completed: false, currentStep: 1 },
    );

    await waitFor(() => {
      expect(capturedJoyrideProps.run).toBe(true);
    }, { timeout: 3000 });

    act(() => {
      capturedJoyrideProps.onEvent({
        action: "close",
        type: "step:after",
        index: 0,
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId("tour-exit-guard")).toBeInTheDocument();
    });
  });

  it("skips to the next step when Joyride reports a missing target", async () => {
    mockUsePathname.mockReturnValue("/dashboard");
    const { PageTourWrapper } = await import("@/components/tour/PageTourWrapper");
    await renderWithProvider(
      <PageTourWrapper enabled={true} />,
      { completed: false, currentStep: 1 },
    );

    await waitFor(() => {
      expect(capturedJoyrideProps.run).toBe(true);
    }, { timeout: 3000 });

    act(() => {
      capturedJoyrideProps.onEvent({
        type: "error:target_not_found",
        index: 0,
        action: "next",
      });
    });

    await waitFor(() => {
      expect(capturedJoyrideProps.stepIndex).toBe(1);
    });
  });
});
