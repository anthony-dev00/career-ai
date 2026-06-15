// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { InterviewSetupHero } from "@/app/(dashboard)/interview/(setup)/InterviewSetupHero";
import type { InterviewSetupHeroSummary } from "@/lib/interview/setup-hero-types";

globalThis.React = React;

const summary: InterviewSetupHeroSummary = {
  metrics: [
    { label: "Session", value: "~6 min" },
    { label: "Tailored", value: "5 prompts" },
    { label: "Feedback", value: "Instant" },
    { label: "History", value: "5 past sessions" },
  ],
};

describe("InterviewSetupHero", () => {
  it("renders the mock interview heading and interviewer summary", () => {
    render(<InterviewSetupHero summary={summary} />);

    expect(
      screen.getByRole("heading", {
        name: "Practice with Jamil before the real thing.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Your interviewer")).toHaveTextContent(
      "Jamil",
    );
    expect(screen.getByAltText("Jamil Thorne")).toBeInTheDocument();
  });

  it("renders metrics from the server summary", () => {
    render(<InterviewSetupHero summary={summary} />);

    for (const metric of summary.metrics) {
      expect(screen.getByText(metric.label)).toBeInTheDocument();
      expect(screen.getByText(metric.value)).toBeInTheDocument();
    }
  });
});
