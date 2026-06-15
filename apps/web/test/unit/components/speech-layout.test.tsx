// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SpeechSetupShell } from "@/app/(dashboard)/speech/SpeechSetupShell";
import type { SpeechSetupHeroSummary } from "@/lib/speech/setup-hero-types";

globalThis.React = React;

const usePathnameMock = vi.fn(() => "/speech/coach");

vi.mock("next/navigation", () => ({
  usePathname: () => usePathnameMock(),
}));

vi.mock("next/image", () => ({
  default: ({
    alt,
    src,
  }: React.ImgHTMLAttributes<HTMLImageElement> & { src: string }) => (
    <span role="img" aria-label={alt ?? ""} data-next-image={src} />
  ),
}));

vi.mock("@/components/speech/SpeechInstUIProvider", () => ({
  SpeechInstUIProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="speech-inst-provider">{children}</div>
  ),
}));

vi.mock("@/components/tour/ModuleTourWrapper", () => ({
  ModuleTourWrapper: ({ moduleId }: { moduleId: string }) => (
    <div data-testid="module-tour-wrapper">{moduleId}</div>
  ),
}));

vi.mock("@/components/tour/StartTutorialButton", () => ({
  StartTutorialButton: ({ moduleId }: { moduleId: string }) => (
    <button type="button">Start {moduleId} tutorial</button>
  ),
}));

const heroSummary: SpeechSetupHeroSummary = {
  metrics: [
    { label: "Session", value: "~4 min" },
    { label: "Focus", value: "Software Developer" },
    { label: "Feedback", value: "Ready" },
    { label: "History", value: "2 sessions" },
  ],
};

describe("SpeechSetupShell", () => {
  beforeEach(() => {
    usePathnameMock.mockReset();
  });

  it("wraps speech setup routes with the shared module shell", () => {
    usePathnameMock.mockReturnValue("/speech/coach");

    render(
      <SpeechSetupShell heroSummary={heroSummary}>
        <main>Speech setup content</main>
      </SpeechSetupShell>,
    );

    expect(
      screen.getByRole("heading", {
        name: "Rehearse with Jamil before you present.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Software Developer")).toBeInTheDocument();
    expect(screen.getByText("2 sessions")).toBeInTheDocument();
    expect(screen.getByText("Speech Coach - Practice Studio")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Jamil Thorne" }),
    ).toBeInTheDocument();
    expect(document.querySelector('[data-tour="speech-header"]')).not.toBeNull();
    expect(
      screen.getByRole("navigation", { name: "Speech sections" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("speech-inst-provider")).toBeInTheDocument();
    expect(screen.getByTestId("module-tour-wrapper")).toHaveTextContent(
      "speech",
    );
    expect(screen.getByText("Speech setup content")).toBeInTheDocument();
  });

  it("does not wrap active speech session routes", () => {
    usePathnameMock.mockReturnValue("/speech/session-123");

    const { container } = render(
      <SpeechSetupShell heroSummary={heroSummary}>
        <main>Active session content</main>
      </SpeechSetupShell>,
    );

    expect(screen.getByText("Active session content")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", {
        name: "Rehearse with Jamil before you present.",
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("module-tour-wrapper")).not.toBeInTheDocument();
    expect(container.querySelector(".rounded-2xl")).toBeNull();
  });
});
