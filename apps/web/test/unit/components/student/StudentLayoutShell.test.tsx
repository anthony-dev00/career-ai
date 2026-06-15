// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, waitFor } from "@testing-library/react";

globalThis.React = React;

const mockRouterPush = vi.fn();
const mockUsePathname = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockRouterPush }),
  usePathname: () => mockUsePathname(),
}));

vi.mock("@instructure/ui", () => ({
  ScreenReaderContent: ({ children }: { children: React.ReactNode }) => (
    <span data-testid="screen-reader-content">{children}</span>
  ),
  InstUISettingsProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="inst-ui-settings-provider">{children}</div>
  ),
}));

vi.mock("@/components/student/StudentInstUIProvider", () => ({
  StudentInstUIProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="inst-ui-provider">{children}</div>
  ),
}));

vi.mock("@/components/student/StudentSidebar", () => ({
  StudentSidebar: () => <div data-testid="student-sidebar">Sidebar</div>,
  GLOBAL_NAV_WIDTH: 80,
}));

vi.mock("@/components/tour/ProductTour", () => ({
  ProductTour: () => <div data-testid="product-tour">Tour</div>,
}));

vi.mock("@/components/tour/TourReplayContext", () => ({
  TourReplayProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="tour-replay-provider">{children}</div>
  ),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockUsePathname.mockReturnValue("/dashboard");
  Object.defineProperty(window, "innerWidth", {
    writable: true,
    configurable: true,
    value: 1280,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function importShell() {
  const { StudentLayoutShell } = await import(
    "@/components/student/StudentLayoutShell"
  );
  return StudentLayoutShell;
}

describe("StudentLayoutShell tour redirect", () => {
  it("redirects to the resume page when currentStep > 0 and not completed", async () => {
    mockUsePathname.mockReturnValue("/dashboard");
    const StudentLayoutShell = await importShell();

    render(
      <StudentLayoutShell
        userName="Test Student"
        userEmail="test@example.com"
        dashboardTourCompleted={false}
        dashboardTourStep={2}
      >
        <div data-testid="children">Content</div>
      </StudentLayoutShell>,
    );

    await waitFor(() => {
      expect(mockRouterPush).toHaveBeenCalledWith("/curriculum/browse");
    });
  });

  it("does not redirect when currentStep is 0", async () => {
    mockUsePathname.mockReturnValue("/dashboard");
    const StudentLayoutShell = await importShell();

    render(
      <StudentLayoutShell
        userName="Test Student"
        userEmail="test@example.com"
        dashboardTourCompleted={false}
        dashboardTourStep={0}
      >
        <div>Content</div>
      </StudentLayoutShell>,
    );

    await waitFor(() => {
      expect(mockRouterPush).not.toHaveBeenCalled();
    });
  });

  it("does not redirect when tour is completed", async () => {
    mockUsePathname.mockReturnValue("/dashboard");
    const StudentLayoutShell = await importShell();

    render(
      <StudentLayoutShell
        userName="Test Student"
        userEmail="test@example.com"
        dashboardTourCompleted={true}
        dashboardTourStep={3}
      >
        <div>Content</div>
      </StudentLayoutShell>,
    );

    await waitFor(() => {
      expect(mockRouterPush).not.toHaveBeenCalled();
    });
  });

  it("does not redirect when already on the correct tour page", async () => {
    mockUsePathname.mockReturnValue("/curriculum/browse");
    const StudentLayoutShell = await importShell();

    render(
      <StudentLayoutShell
        userName="Test Student"
        userEmail="test@example.com"
        dashboardTourCompleted={false}
        dashboardTourStep={2}
      >
        <div>Content</div>
      </StudentLayoutShell>,
    );

    await waitFor(() => {
      expect(mockRouterPush).not.toHaveBeenCalled();
    });
  });

  it("redirects only once — subsequent pathname changes do not trigger additional redirects", async () => {
    mockUsePathname.mockReturnValue("/dashboard");
    const StudentLayoutShell = await importShell();

    const { rerender } = render(
      <StudentLayoutShell
        userName="Test Student"
        userEmail="test@example.com"
        dashboardTourCompleted={false}
        dashboardTourStep={3}
      >
        <div>Content</div>
      </StudentLayoutShell>,
    );

    await waitFor(() => {
      expect(mockRouterPush).toHaveBeenCalledTimes(1);
      expect(mockRouterPush).toHaveBeenCalledWith("/interview/new");
    });

    // Simulate navigation away (the component does not remount in Next.js
    // App Router, but pathname updates). The ref guard prevents a second
    // redirect.
    mockUsePathname.mockReturnValue("/account");
    rerender(
      <StudentLayoutShell
        userName="Test Student"
        userEmail="test@example.com"
        dashboardTourCompleted={false}
        dashboardTourStep={3}
      >
        <div>Content</div>
      </StudentLayoutShell>,
    );

    // Should still only have the original redirect
    await waitFor(() => {
      expect(mockRouterPush).toHaveBeenCalledTimes(1);
    });
  });
});
