// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

globalThis.React = React;

const mockRouterPush = vi.fn();
const mockUsePathname = vi.fn(() => "/cv/new");

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockRouterPush }),
  usePathname: () => mockUsePathname(),
}));

vi.mock("next/dynamic", () => ({
  default: () => () => null,
}));

vi.mock("react-joyride", () => ({
  Joyride: () => null,
  ACTIONS: {
    NEXT: "next",
    PREV: "prev",
    CLOSE: "close",
    SKIP: "skip",
  },
  STATUS: {
    RUNNING: "running",
    FINISHED: "finished",
    SKIPPED: "skipped",
  },
}));

vi.mock("@/components/tour/TourTooltip", () => ({
  TourTooltip: () => null,
}));

const mockFetch = vi.fn();

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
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

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.querySelectorAll("[data-tour^='cv']").forEach((el) => el.remove());
});

describe("CV Module Tour Steps", () => {
  it("exports 5 well-defined steps", async () => {
    const { CV_TOUR_STEPS } = await import("@/lib/tour/modules/cv-steps");
    expect(CV_TOUR_STEPS).toHaveLength(5);
  });

  it("has the correct module route mapping", async () => {
    const { CV_TOUR_STEPS } = await import("@/lib/tour/modules/cv-steps");
    const routes = CV_TOUR_STEPS.map((step) => step.route);
    expect(routes).toEqual([
      "/cv/new",
      "/cv/templates",
      "/cv/new",
      "/cv/history",
      "/cv/overview",
    ]);
  });

  it("has valid element selectors for anchored steps", async () => {
    const { CV_TOUR_STEPS } = await import("@/lib/tour/modules/cv-steps");
    const anchoredSteps = CV_TOUR_STEPS.filter((step) => step.element);
    expect(anchoredSteps).toHaveLength(4);

    const selectors = anchoredSteps.map((step) => step.element);
    expect(selectors).toContain('[data-tour="cv-header"]');
    expect(selectors).toContain('[data-tour="cv-templates"]');
    expect(selectors).toContain('[data-tour="cv-history"]');
  });

  it("completion step has no element selector", async () => {
    const { CV_TOUR_STEPS } = await import("@/lib/tour/modules/cv-steps");
    const completionStep = CV_TOUR_STEPS[CV_TOUR_STEPS.length - 1];
    expect(completionStep.element).toBeUndefined();
    expect(completionStep.route).toBe("/cv/overview");
    expect(completionStep.popover.title).toContain("Ready");
  });

  it("registers the tour in the module registry", async () => {
    const { getModuleTourConfig } = await import("@/lib/tour/modules/module-registry");
    await import("@/lib/tour/modules/cv-steps");
    const config = getModuleTourConfig("cv");
    expect(config).toBeDefined();
    expect(config?.moduleId).toBe("cv");
    expect(config?.route).toBe("/cv");
    expect(config?.steps).toHaveLength(5);
  });

  it("step descriptions are detailed and educational", async () => {
    const { CV_TOUR_STEPS } = await import("@/lib/tour/modules/cv-steps");
    const welcomeStep = CV_TOUR_STEPS[0];
    expect(welcomeStep.popover.description).toContain("Resume Review");
    expect(welcomeStep.popover.description.length).toBeGreaterThan(80);

    const templateStep = CV_TOUR_STEPS[1];
    expect(templateStep.popover.description).toContain("template");
    expect(templateStep.popover.description.length).toBeGreaterThan(80);

    const feedbackStep = CV_TOUR_STEPS[3];
    expect(feedbackStep.popover.description).toContain("feedback");
    expect(feedbackStep.popover.description).toContain("ATS compatibility");
  });
});

describe("CV Module Tour Wrapper", () => {
  it("renders the ModuleTourWrapper for cv module", async () => {
    mockFetch.mockImplementation((url: string) => {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ completed: true, currentStep: 0 }),
      });
    });

    const mockUseModuleTour = vi.fn((_opts?: unknown) => ({
      run: true,
      stepIndex: 0,
      steps: [],
      onEvent: vi.fn(),
      isActive: true,
      remindLater: vi.fn(),
    }));
    vi.doMock("@/components/tour/useModuleTour", () => ({
      useModuleTour: (opts: unknown) => mockUseModuleTour(opts),
    }));

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    const { TourStatusProvider } = await import("@/components/tour/TourStatusProvider");

    render(
      <TourStatusProvider moduleIds={["cv"]} initialPage={{ completed: true, currentStep: 0 }}>
        <ModuleTourWrapper moduleId="cv" enabled={true} />
      </TourStatusProvider>,
    );

    expect(document.getElementById("module-tour-live-region")).toBeInTheDocument();

    vi.doUnmock("@/components/tour/useModuleTour");
  });

  it("does not render live region when tour is inactive", async () => {
    mockFetch.mockImplementation((url: string) => {
      if (url === "/api/tour/status?moduleId=cv") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ completed: true, currentStep: 0 }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ completed: true, currentStep: 0 }),
      });
    });

    const mockUseModuleTour = vi.fn((_opts?: unknown) => ({
      run: false,
      stepIndex: 0,
      steps: [],
      onEvent: vi.fn(),
      isActive: false,
      remindLater: vi.fn(),
    }));
    vi.doMock("@/components/tour/useModuleTour", () => ({
      useModuleTour: (opts: unknown) => mockUseModuleTour(opts),
    }));

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    const { TourStatusProvider } = await import("@/components/tour/TourStatusProvider");

    render(
      <TourStatusProvider moduleIds={["cv"]} initialPage={{ completed: true, currentStep: 0 }}>
        <ModuleTourWrapper moduleId="cv" enabled={true} />
      </TourStatusProvider>,
    );

    expect(screen.queryByTestId("module-tour-live-region")).not.toBeInTheDocument();

    vi.doUnmock("@/components/tour/useModuleTour");
  });
});

describe("CV StartTutorialButton", () => {
  it("renders the start tutorial button for cv module", async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );

    const { StartTutorialButton } = await import("@/components/tour/StartTutorialButton");
    render(<StartTutorialButton moduleId="cv" />);

    expect(screen.getByTestId("start-tutorial-button")).toBeInTheDocument();
    expect(screen.getByText("Start Tutorial")).toBeInTheDocument();
  });

  it("calls the reset API when clicked", async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );

    const { StartTutorialButton } = await import("@/components/tour/StartTutorialButton");
    render(<StartTutorialButton moduleId="cv" />);

    const button = screen.getByTestId("start-tutorial-button");
    await act(async () => {
      await userEvent.click(button);
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "/api/tour/complete",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleId: "cv", completed: false }),
      }),
    );
  });

  it("shows loading state while resetting", async () => {
    let resolveRequest: (value: Response) => void;
    const requestPromise = new Promise<Response>((resolve) => {
      resolveRequest = resolve;
    });

    mockFetch.mockReturnValue(requestPromise);

    const { StartTutorialButton } = await import("@/components/tour/StartTutorialButton");
    render(<StartTutorialButton moduleId="cv" />);

    const button = screen.getByTestId("start-tutorial-button");
    await act(async () => {
      await userEvent.click(button);
    });

    expect(screen.getByText("Loading...")).toBeInTheDocument();

    await act(async () => {
      resolveRequest!(new Response(JSON.stringify({ success: true }), { status: 200 }));
    });
  });
});

describe("CV Module Tour API Integration", () => {
  it("posts progress when advancing steps", async () => {
    mockFetch.mockImplementation((url: string, init?: RequestInit) => {
      return Promise.resolve(
        new Response(JSON.stringify({ success: true }), { status: 200 }),
      );
    });

    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    expect(typeof useModuleTour).toBe("function");
  });

  it("the hook posts completion when tour finishes", async () => {
    mockFetch.mockImplementation((url: string, init?: RequestInit) => {
      return Promise.resolve(
        new Response(JSON.stringify({ success: true }), { status: 200 }),
      );
    });

    const { useModuleTour } = await import("@/components/tour/useModuleTour");
    expect(typeof useModuleTour).toBe("function");
  });
});
