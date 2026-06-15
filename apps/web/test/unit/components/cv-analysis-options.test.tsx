// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { CareerCluster } from "@/types/simulations/data";

globalThis.React = React;

const pushMock = vi.fn();
const replaceMock = vi.fn();
const getSessionMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/cv/new",
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@instructure/ui", () => ({
  View: ({ children }: { children?: React.ReactNode }) =>
    React.createElement("div", null, children),
}));

vi.mock("@/components/tour/TourTooltip", () => ({
  TourTooltip: () => null,
}));

vi.mock("@/lib/auth/client", () => ({
  getSession: getSessionMock,
}));

vi.mock("@/components/credits/CreditBanner", () => ({
  CreditBanner: () => <div data-testid="credit-banner" />,
}));

vi.mock("@/components/curriculum/shared/ReturnToLesson", () => ({
  ReturnToLesson: () => <div data-testid="return-to-lesson" />,
}));

vi.mock("@/components/usage/SessionErrorToast", () => ({
  showSessionError: vi.fn(),
}));

vi.mock("@/lib/session-errors", () => ({
  parseSessionError: vi.fn(() => ({ kind: "generic", message: "Failed" })),
}));

vi.mock("@/components/usage/SessionErrorDisplay", () => ({
  SessionErrorDisplay: () => <div data-testid="session-error" />,
}));

vi.mock("@/components/cv/new/Step1Upload", () => ({
  Step1Upload: ({ onFileSelect }: { onFileSelect: (file: File) => void }) => (
    <button
      type="button"
      onClick={() =>
        onFileSelect(
          new File(["resume"], "resume.pdf", { type: "application/pdf" }),
        )
      }
    >
      Upload mock resume
    </button>
  ),
}));

vi.mock("@/components/wizard", () => ({
  ClusterCardGrid: ({
    onSelectCluster,
    onSelectRole,
  }: {
    onSelectCluster: (area: CareerCluster) => void;
    onSelectRole: (role: string) => void;
  }) => (
    <div data-testid="cluster-card-grid">
      <button
        type="button"
        onClick={() => onSelectCluster("Business Management & Administration")}
      >
        Select career area
      </button>
      <button type="button" onClick={() => onSelectRole("Office Manager")}>
        Select target role
      </button>
    </div>
  ),
  WizardShell: ({
    header,
    main,
    side,
    nav,
  }: {
    header: React.ReactNode;
    main: React.ReactNode;
    side: React.ReactNode;
    nav: React.ReactNode;
  }) => (
    <div>
      {header}
      {main}
      {side}
      {nav}
    </div>
  ),
  WizardHeader: ({
    title,
    description,
  }: {
    title: string;
    description: string;
  }) => (
    <header>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  ),
  WizardSidebar: () => <aside data-testid="wizard-sidebar" />,
  WizardSideCard: ({
    title,
    children,
  }: {
    title?: string;
    children?: React.ReactNode;
  }) => (
    <section>
      {title ? <h2>{title}</h2> : null}
      {children}
    </section>
  ),
  WizardNav: ({
    canBack,
    onBack,
    nextLabel,
    nextDisabled,
    onNext,
  }: {
    canBack?: boolean;
    onBack?: () => void;
    nextLabel?: string;
    nextDisabled?: boolean;
    onNext?: () => void;
  }) => (
    <nav>
      <button type="button" disabled={nextDisabled} onClick={onNext}>
        {nextLabel}
      </button>
      {canBack ? (
        <button type="button" onClick={onBack}>
          Back
        </button>
      ) : null}
    </nav>
  ),
}));

const careerClusters = ["Business Management & Administration"] as const;
const careerClusterRoles = {
  "Business Management & Administration": ["Office Manager"],
} satisfies Record<CareerCluster, readonly string[]>;

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:mock-resume"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
  getSessionMock.mockResolvedValue({ jwt: "test-jwt" });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ success: true, session_id: "cv-session-1" }),
        { status: 200 },
      ),
    ),
  );
});

describe("Step2TargetRole", () => {
  it("renders only role context controls without unused tailoring options", async () => {
    const { Step2TargetRole } = await import(
      "@/components/cv/new/Step2TargetRole"
    );

    render(
      <Step2TargetRole
        careerClusters={careerClusters}
        careerClusterRoles={careerClusterRoles}
        careerArea=""
        setCareerArea={vi.fn()}
        targetRole=""
        setTargetRole={vi.fn()}
      />,
    );

    expect(screen.getByTestId("cluster-card-grid")).toBeInTheDocument();
    expect(screen.queryByText(/job description/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/experience level/i)).not.toBeInTheDocument();
  });
});

describe("CVAnalysisClient", () => {
  it("starts analysis without persisting removed option fields", async () => {
    const user = userEvent.setup();
    const { CVAnalysisClient } = await import(
      "@/components/cv/new/CVAnalysisClient"
    );

    render(
      <CVAnalysisClient
        careerClusters={careerClusters}
        careerClusterRoles={careerClusterRoles}
      />,
    );

    await user.click(screen.getByRole("button", { name: /upload mock resume/i }));
    await user.click(
      screen.getByRole("button", { name: /continue to target role/i }),
    );
    await user.click(screen.getByRole("button", { name: /select career area/i }));
    await user.click(screen.getByRole("button", { name: /select target role/i }));
    await user.click(screen.getByRole("button", { name: /run analysis/i }));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/cv/cv-session-1/results");
    });

    const stored = JSON.parse(
      window.sessionStorage.getItem("cv-analysis-options:cv-session-1") ?? "{}",
    ) as Record<string, unknown>;

    expect(stored).toEqual({
      target_role: "Office Manager",
      target_focus: "Business Management & Administration",
    });
    expect(stored).not.toHaveProperty("experience_level");
    expect(stored).not.toHaveProperty("focus_areas");
    expect(stored).not.toHaveProperty("job_description");
  });
});
