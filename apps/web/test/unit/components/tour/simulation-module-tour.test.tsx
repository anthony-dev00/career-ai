// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

globalThis.React = React;

const mockRouterPush = vi.fn();
let mockPathname = "/simulations/new";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockRouterPush }),
  usePathname: () => mockPathname,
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

const mockRemindLater = vi.fn();
const mockUseModuleTour = vi.fn((_opts?: unknown) => ({
  run: false,
  stepIndex: 0,
  steps: [],
  onEvent: vi.fn(),
  isActive: false,
  remindLater: mockRemindLater,
}));

vi.mock("@/components/tour/useModuleTour", () => ({
  useModuleTour: (opts: unknown) => mockUseModuleTour(opts),
}));

const mockFetch = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();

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

  mockFetch.mockImplementation((url: string) => {
    if (url === "/api/tour/status?moduleId=simulation") {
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
  cleanup();
  vi.unstubAllGlobals();
  mockPathname = "/simulations/new";
});

// Register the simulation module tour for these tests
import "@/lib/tour/modules/simulation-steps";

// ---- Tests --------------------------------------------------------------

describe("Simulation Module Tour", () => {
  it("registers the simulation tour config with 6 steps", async () => {
    const { getModuleTourConfig } = await import(
      "@/lib/tour/modules/module-registry"
    );
    const config = getModuleTourConfig("simulation");
    expect(config).toBeDefined();
    expect(config?.moduleId).toBe("simulation");
    expect(config?.route).toBe("/simulations");
    expect(config?.steps).toHaveLength(6);
  });

  it("has correct step routes and elements", async () => {
    const { getModuleTourConfig } = await import(
      "@/lib/tour/modules/module-registry"
    );
    const config = getModuleTourConfig("simulation");
    expect(config).toBeDefined();

    const steps = config!.steps;
    expect(steps[0].route).toBe("/simulations/new");
    expect(steps[0].element).toBe('[data-tour="simulations-header"]');

    expect(steps[1].route).toBe("/simulations/new");
    expect(steps[1].element).toBe('[data-tour="simulation-list"]');

    expect(steps[2].route).toBe("/simulations/new");
    expect(steps[2].element).toBe('[data-tour="simulation-scenarios"]');

    expect(steps[3].route).toBe("/simulations/overview");
    expect(steps[3].element).toBe('[data-tour="simulation-overview"]');

    expect(steps[4].route).toBe("/simulations/history");
    expect(steps[4].element).toBe('[data-tour="simulation-history"]');

    expect(steps[5].route).toBe("/simulations/history");
    expect(steps[5].element).toBeUndefined();
  });
});

describe("Simulation ModuleTourWrapper", () => {
  it("renders live region when tour is active", async () => {
    mockUseModuleTour.mockReturnValue({
      run: true,
      stepIndex: 0,
      steps: [],
      onEvent: vi.fn(),
      isActive: true,
      remindLater: mockRemindLater,
    });

    const { ModuleTourWrapper } = await import(
      "@/components/tour/ModuleTourWrapper"
    );
    render(<ModuleTourWrapper moduleId="simulation" enabled={true} />);
    expect(document.getElementById("module-tour-live-region")).toBeInTheDocument();
  });

  it("does not render live region when tour is inactive", async () => {
    mockUseModuleTour.mockReturnValue({
      run: false,
      stepIndex: 0,
      steps: [],
      onEvent: vi.fn(),
      isActive: false,
      remindLater: mockRemindLater,
    });

    const { ModuleTourWrapper } = await import(
      "@/components/tour/ModuleTourWrapper"
    );
    render(<ModuleTourWrapper moduleId="simulation" enabled={true} />);
    expect(document.getElementById("module-tour-live-region")).not.toBeInTheDocument();
  });
});
