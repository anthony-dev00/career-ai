// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { registerModuleTour, MODULE_TOUR_REGISTRY } from "@/lib/tour/modules/module-registry";

vi.mock("react-joyride", () => ({
  ACTIONS: { NEXT: "next", PREV: "prev", CLOSE: "close", SKIP: "skip" },
  EVENTS: { TARGET_NOT_FOUND: "error:target_not_found", ERROR: "error" },
  STATUS: { RUNNING: "running", FINISHED: "finished", SKIPPED: "skipped" },
}));

const mockRouterPush = vi.fn();
const mockRouter = { push: mockRouterPush };
let mockPathname = "/interview/new";

vi.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPathname,
}));

vi.mock("@/lib/logger", () => ({
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const mockFetch = vi.fn();

vi.mock("@/components/tour/TourStatusProvider", () => ({
  useOptionalTourStatus: () => null,
}));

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

// Register the interview module tour for these tests
import "@/lib/tour/modules/interview-steps";

beforeEach(() => {
  vi.clearAllMocks();
  mockPathname = "/interview/new";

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

  // Default fetch mock: interview not completed
  mockFetch.mockImplementation((url: string) => {
    if (url === "/api/tour/status?moduleId=interview") {
      return Promise.resolve(
        new Response(JSON.stringify({ completed: false, currentStep: 0 }), { status: 200 }),
      );
    }
    return Promise.resolve(
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete MODULE_TOUR_REGISTRY["cv"];
});

function mockStatusResponse(body: { completed: boolean; currentStep: number }) {
  mockFetch.mockImplementation((url: string) => {
    if (url === "/api/tour/status?moduleId=interview") {
      return Promise.resolve(
        new Response(JSON.stringify(body), { status: 200 }),
      );
    }
    return Promise.resolve(
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
  });
}

// ---- Tests --------------------------------------------------------------

describe("useModuleTour", () => {
  it("does not initialize when enabled is false", async () => {
    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: false }),
    );

    expect(result.current.run).toBe(false);
    expect(result.current.isActive).toBe(false);
    expect(mockFetch).not.toHaveBeenCalledWith("/api/tour/status?moduleId=interview");
  });

  it("does not start tour if module is completed", async () => {
    mockStatusResponse({ completed: true, currentStep: 0 });

    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: true }),
    );

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith("/api/tour/status?moduleId=interview");
    });

    expect(result.current.run).toBe(false);
    expect(result.current.isActive).toBe(false);
  });

  it("does not start tour if module config is not found", async () => {
    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "unknown-module", enabled: true }),
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(result.current.run).toBe(false);
    expect(result.current.isActive).toBe(false);
  });

  it("starts the tour when module is not completed", async () => {
    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: true }),
    );

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    }, { timeout: 3000 });

    expect(result.current.run).toBe(true);
    expect(result.current.steps.length).toBe(2);
  });

  it("POSTs to /api/tour/progress when advancing within the tour", async () => {
    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: true }),
    );

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    }, { timeout: 3000 });

    act(() => {
      result.current.onEvent({
        action: "next",
        type: "step:after",
        index: 0,
        status: "running",
      } as any);
    });

    expect(result.current.stepIndex).toBe(1);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/tour/progress",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ step: 1, moduleId: "interview" }),
        }),
      );
    });
  });

  it("navigates to next page when finishing the last step on current page", async () => {
    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: true }),
    );

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    }, { timeout: 3000 });

    act(() => {
      result.current.onEvent({
        action: "next",
        type: "step:after",
        index: 1,
        status: "running",
      } as any);
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/tour/progress",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ step: 2, moduleId: "interview" }),
        }),
      );
    });

    expect(mockRouterPush).toHaveBeenCalledWith("/interview/history");
    expect(result.current.run).toBe(false);
  });

  it("POSTs to /api/tour/complete and calls onCompleted when finishing the final step", async () => {
    const onCompleted = vi.fn();
    mockPathname = "/interview/overview";
    mockStatusResponse({ completed: false, currentStep: 3 });

    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: true, onCompleted }),
    );

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    }, { timeout: 3000 });

    act(() => {
      result.current.onEvent({
        action: "next",
        type: "step:after",
        index: 1,
        status: "running",
      } as any);
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/tour/complete",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ moduleId: "interview" }),
        }),
      );
    });

    expect(onCompleted).toHaveBeenCalled();
    expect(result.current.run).toBe(false);
    expect(result.current.isActive).toBe(false);

    mockPathname = "/interview/new";
  });

  it("calls onExitRequested when CLOSE action is fired", async () => {
    const onExitRequested = vi.fn();

    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: true, onExitRequested }),
    );

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    }, { timeout: 3000 });

    act(() => {
      result.current.onEvent({
        action: "close",
        index: 0,
        status: "running",
        type: "step:after",
      } as any);
    });

    expect(onExitRequested).toHaveBeenCalled();
  });

  it("calls onDismissed when tour is skipped", async () => {
    const onDismissed = vi.fn();

    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: true, onDismissed }),
    );

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    }, { timeout: 3000 });

    act(() => {
      result.current.onEvent({
        status: "skipped",
        index: 0,
        action: "skip",
        type: "tour:end",
      } as any);
    });

    expect(onDismissed).toHaveBeenCalled();
    expect(result.current.run).toBe(false);
    expect(result.current.isActive).toBe(false);
  });

  it("announces the active step into the live region on step:before", async () => {
    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: true }),
    );

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    }, { timeout: 3000 });

    const liveRegion = document.createElement("div");
    liveRegion.id = "module-tour-live-region";
    document.body.appendChild(liveRegion);

    act(() => {
      result.current.onEvent({
        type: "step:before",
        index: 0,
        status: "running",
        action: "next",
      } as any);
    });

    expect(liveRegion.textContent).toBe("interview tour: step 1 of 5");

    document.body.removeChild(liveRegion);
  });

  it("resumes from the saved currentStep", async () => {
    mockStatusResponse({ completed: false, currentStep: 1 });

    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: true }),
    );

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    }, { timeout: 3000 });

    expect(result.current.stepIndex).toBe(1);
  });

  it("marks complete and skips if currentStep exceeds total steps", async () => {
    mockStatusResponse({ completed: false, currentStep: 10 });

    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: true }),
    );

    expect(result.current.run).toBe(false);
    expect(result.current.isActive).toBe(false);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/tour/complete",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ moduleId: "interview" }),
        }),
      );
    }, { timeout: 6000 });
  });

  it("remindLater stops the tour and saves progress", async () => {
    const onDismissed = vi.fn();
    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: true, onDismissed }),
    );

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    }, { timeout: 3000 });

    // Advance so lastOverallStepRef is set
    act(() => {
      result.current.onEvent({
        action: "next",
        type: "step:after",
        index: 0,
        status: "running",
      } as any);
    });

    expect(result.current.stepIndex).toBe(1);

    await act(async () => {
      await result.current.remindLater();
    });

    expect(result.current.run).toBe(false);
    expect(result.current.isActive).toBe(false);
    expect(onDismissed).toHaveBeenCalled();

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/tour/progress",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ step: 1, moduleId: "interview" }),
        }),
      );
    });
  });

  it("decrements stepIndex on PREV", async () => {
    mockStatusResponse({ completed: false, currentStep: 1 });

    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "interview", enabled: true }),
    );

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    }, { timeout: 3000 });

    expect(result.current.stepIndex).toBe(1);

    act(() => {
      result.current.onEvent({
        action: "prev",
        type: "step:after",
        index: 1,
        status: "running",
      } as any);
    });

    expect(result.current.stepIndex).toBe(0);
  });

  it("skips dynamic segments when navigating to the next page", async () => {
    registerModuleTour({
      moduleId: "cv",
      route: "/cv",
      steps: [
        { route: "/cv/list", popover: { title: "List", description: "List page" } },
        { route: "/cv/[id]/builder", popover: { title: "Builder", description: "Builder page" } },
        { route: "/cv/[id]/preview", popover: { title: "Preview", description: "Preview page" } },
        { route: "/cv/share", popover: { title: "Share", description: "Share page" } },
      ],
    });

    mockPathname = "/cv/list";
    mockFetch.mockImplementation((url: string) => {
      if (url === "/api/tour/status?moduleId=cv") {
        return Promise.resolve(
          new Response(JSON.stringify({ completed: false, currentStep: 0 }), { status: 200 }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ success: true }), { status: 200 }),
      );
    });

    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    const { result } = renderHook(() =>
      useModuleTour({ moduleId: "cv", enabled: true }),
    );

    await waitFor(() => {
      expect(result.current.isActive).toBe(true);
    }, { timeout: 3000 });

    act(() => {
      result.current.onEvent({
        action: "next",
        type: "step:after",
        index: 0,
        status: "running",
      } as any);
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/tour/progress",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ step: 3, moduleId: "cv" }),
        }),
      );
    });

    expect(mockRouterPush).toHaveBeenCalledWith("/cv/share");
    expect(result.current.run).toBe(false);

    mockPathname = "/interview/new";
  });
});
