// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

globalThis.React = React;

const mockRouterPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockRouterPush }),
  usePathname: () => "/dashboard",
}));

const mockFetch = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// Helper to render ResumeTourBanner inside TourStatusProvider
async function renderWithProvider(
  ui: React.ReactElement,
  opts?: {
    initialPage?: { completed: boolean; currentStep: number };
    moduleIds?: string[];
  },
) {
  const { TourStatusProvider } = await import("@/components/tour/TourStatusProvider");

  // Mock fetch responses for the provider
  mockFetch.mockImplementation((url: string) => {
    if (url === "/api/tour/status" && !url.includes("moduleId")) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(opts?.initialPage ?? { completed: true, currentStep: 0 }),
      });
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ completed: true, currentStep: 0 }),
    });
  });

  return render(
    <TourStatusProvider
      initialPage={opts?.initialPage}
      moduleIds={opts?.moduleIds}
    >
      {ui}
    </TourStatusProvider>,
  );
}

describe("ResumeTourBanner", () => {
  it("shows when currentStep > 0 and not completed", async () => {
    const { ResumeTourBanner } = await import("@/components/tour/ResumeTourBanner");
    await renderWithProvider(
      <ResumeTourBanner />,
      { initialPage: { completed: false, currentStep: 3 } },
    );

    await waitFor(() => {
      expect(screen.getByTestId("resume-tour-banner")).toBeInTheDocument();
    });
    expect(screen.getByText(/Tour in progress:/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Resume/i })).toBeInTheDocument();
  });

  it("navigates to the correct page on Resume click", async () => {
    // currentStep=2 corresponds to curriculum/browse (stepIndex 2)
    const { ResumeTourBanner } = await import("@/components/tour/ResumeTourBanner");
    await renderWithProvider(
      <ResumeTourBanner />,
      { initialPage: { completed: false, currentStep: 2 } },
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Resume/i })).toBeInTheDocument();
    });

    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: /Resume/i }));
    });

    expect(mockRouterPush).toHaveBeenCalledWith("/curriculum/browse");
  });

  it("does not show when tour is completed", async () => {
    const { ResumeTourBanner } = await import("@/components/tour/ResumeTourBanner");
    const { container } = await renderWithProvider(
      <ResumeTourBanner />,
      { initialPage: { completed: true, currentStep: 0 } },
    );

    // Wait for provider to settle
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });

    expect(container.querySelector('[data-testid="resume-tour-banner"]')).not.toBeInTheDocument();
  });

  it("does not show when currentStep is 0", async () => {
    const { ResumeTourBanner } = await import("@/components/tour/ResumeTourBanner");
    const { container } = await renderWithProvider(
      <ResumeTourBanner />,
      { initialPage: { completed: false, currentStep: 0 } },
    );

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });

    expect(container.querySelector('[data-testid="resume-tour-banner"]')).not.toBeInTheDocument();
  });

  it("returns null when rendered outside TourStatusProvider", async () => {
    const { ResumeTourBanner } = await import("@/components/tour/ResumeTourBanner");
    const { container } = render(<ResumeTourBanner />);

    // Without provider, useOptionalTourStatus returns null, banner returns null
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the correct group title for the current step", async () => {
    // currentStep=4 corresponds to speech/coach (stepIndex 4)
    const { ResumeTourBanner } = await import("@/components/tour/ResumeTourBanner");
    await renderWithProvider(
      <ResumeTourBanner />,
      { initialPage: { completed: false, currentStep: 4 } },
    );

    await waitFor(() => {
      expect(screen.getByTestId("resume-tour-banner")).toBeInTheDocument();
    });

    expect(screen.getByText(/Speech Coach/i)).toBeInTheDocument();
  });
});
