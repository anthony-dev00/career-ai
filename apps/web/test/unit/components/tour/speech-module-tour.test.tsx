// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";

globalThis.React = React;

const mockFetch = vi.fn();

let mockPathname = "/speech/overview";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", mockFetch);
  mockPathname = "/speech/overview";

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
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.querySelectorAll("[data-tour^='speech']").forEach((el) => el.remove());
});

// Populate the registry before importing components
import "@/lib/tour/modules/speech-steps";

import { getModuleTourConfig } from "@/lib/tour/modules/module-registry";

/* --- Mocks --- */

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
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

vi.mock("@/lib/auth/client", () => ({
  useSession: () => ({ data: { user: { id: "u1" } }, status: "authenticated" }),
}));

/* --- Helpers --- */

function addSpeechHeaderElement() {
  const el = document.createElement("div");
  el.setAttribute("data-tour", "speech-header");
  el.id = "__test-speech-header__";
  document.body.appendChild(el);
}

async function renderWithProvider(
  ui: React.ReactElement,
  moduleStatus?: { completed: boolean; currentStep: number },
) {
  const { TourStatusProvider } = await import("@/components/tour/TourStatusProvider");

  mockFetch.mockImplementation((url: string) => {
    if (url === "/api/tour/status" && !url.includes("moduleId")) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ completed: true, currentStep: 0 }),
      });
    }
    if (url.includes("moduleId=speech")) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(moduleStatus ?? { completed: true, currentStep: 0 }),
      });
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ success: true }),
    });
  });

  return render(
    <TourStatusProvider moduleIds={["speech"]} initialPage={{ completed: true, currentStep: 0 }}>
      {ui}
    </TourStatusProvider>,
  );
}

/* --- Tests --- */

describe("Speech Coach Module Tour", () => {
  it("registers the speech module tour config in the registry", () => {
    const config = getModuleTourConfig("speech");
    expect(config).toBeDefined();
    expect(config?.moduleId).toBe("speech");
    expect(config?.steps.length).toBe(6);
    expect(config?.route).toBe("/speech");
  });

  it("has the correct routes for each step", () => {
    const config = getModuleTourConfig("speech");
    const steps = config?.steps ?? [];

    expect(steps[0].route).toBe("/speech/overview");
    expect(steps[1].route).toBe("/speech/overview");
    expect(steps[2].route).toBe("/speech/overview");
    expect(steps[3].route).toBe("/speech/history");
    expect(steps[4].route).toBe("/speech/history");
    expect(steps[5].route).toBe("/speech/history");
  });

  it("has descriptive, educational popover content for each step", () => {
    const config = getModuleTourConfig("speech");
    const steps = config?.steps ?? [];

    steps.forEach((step, i) => {
      expect(step.popover.title, `Step ${i + 1} title`).toBeTruthy();
      expect(step.popover.description, `Step ${i + 1} description`).toBeTruthy();
      expect(
        step.popover.description.length,
        `Step ${i + 1} description length`,
      ).toBeGreaterThan(50);
    });
  });

  it("initializes ModuleTourWrapper with provider context", async () => {
    vi.resetModules();
    addSpeechHeaderElement();

    const mockUseModuleTour = vi.fn(() => ({
      run: true,
      stepIndex: 0,
      steps: [],
      onEvent: vi.fn(),
      isActive: true,
      remindLater: vi.fn(),
    }));
    vi.doMock("@/components/tour/useModuleTour", () => ({
      useModuleTour: (...args: unknown[]) => mockUseModuleTour(...args),
    }));

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    await renderWithProvider(
      <ModuleTourWrapper moduleId="speech" enabled={true} />,
      { completed: false, currentStep: 0 },
    );

    expect(document.getElementById("module-tour-live-region")).toBeInTheDocument();

    vi.doUnmock("@/components/tour/useModuleTour");
  });

  it("does not show live region when tour is already completed", async () => {
    vi.resetModules();
    const mockUseModuleTour = vi.fn(() => ({
      run: false,
      stepIndex: 0,
      steps: [],
      onEvent: vi.fn(),
      isActive: false,
      remindLater: vi.fn(),
    }));
    vi.doMock("@/components/tour/useModuleTour", () => ({
      useModuleTour: (...args: unknown[]) => mockUseModuleTour(...args),
    }));

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    await renderWithProvider(
      <ModuleTourWrapper moduleId="speech" enabled={true} />,
      { completed: true, currentStep: 5 },
    );

    expect(document.getElementById("module-tour-live-region")).not.toBeInTheDocument();

    vi.doUnmock("@/components/tour/useModuleTour");
  });

  it("skips initialization when enabled is false", async () => {
    vi.resetModules();
    const mockUseModuleTour = vi.fn(() => ({
      run: false,
      stepIndex: 0,
      steps: [],
      onEvent: vi.fn(),
      isActive: false,
      remindLater: vi.fn(),
    }));
    vi.doMock("@/components/tour/useModuleTour", () => ({
      useModuleTour: (...args: unknown[]) => mockUseModuleTour(...args),
    }));

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    await renderWithProvider(
      <ModuleTourWrapper moduleId="speech" enabled={false} />,
    );

    expect(document.getElementById("module-tour-live-region")).not.toBeInTheDocument();

    vi.doUnmock("@/components/tour/useModuleTour");
  });

  it("announces tour state changes for screen readers", async () => {
    vi.resetModules();
    const mockUseModuleTour = vi.fn(() => ({
      run: true,
      stepIndex: 0,
      steps: [],
      onEvent: vi.fn(),
      isActive: true,
      remindLater: vi.fn(),
    }));
    vi.doMock("@/components/tour/useModuleTour", () => ({
      useModuleTour: (...args: unknown[]) => mockUseModuleTour(...args),
    }));

    const { ModuleTourWrapper } = await import("@/components/tour/ModuleTourWrapper");
    await renderWithProvider(
      <ModuleTourWrapper moduleId="speech" enabled={true} />,
    );

    const liveRegion = document.getElementById("module-tour-live-region");
    expect(liveRegion).toBeInTheDocument();
    expect(liveRegion).toHaveAttribute("aria-live", "polite");

    vi.doUnmock("@/components/tour/useModuleTour");
  });

  it("has data-tour selectors for all anchored steps", () => {
    const config = getModuleTourConfig("speech");
    const steps = config?.steps ?? [];

    const anchoredSteps = steps.filter((s) => s.element);
    expect(anchoredSteps.length).toBe(4);

    const selectors = anchoredSteps.map((s) => s.element);
    expect(selectors).toContain('[data-tour="speech-header"]');
    expect(selectors).toContain('[data-tour="speech-overview"]');
    expect(selectors).toContain('[data-tour="speech-history"]');
    expect(selectors).toContain('[data-tour="speech-insights"]');
  });
});
