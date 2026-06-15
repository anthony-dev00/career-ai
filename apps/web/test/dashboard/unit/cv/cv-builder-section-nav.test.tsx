// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  CVBuilderSectionNav,
  type BuilderSectionMeta,
} from "@/components/cv/builder/CVBuilderSectionNav";

globalThis.React = React;

const SAMPLE_SECTIONS: BuilderSectionMeta[] = [
  {
    id: "contact",
    label: "Contact",
    completed: true,
    completionPercent: 100,
  },
  {
    id: "summary",
    label: "Summary",
    completed: false,
    completionPercent: 25,
  },
  {
    id: "experience",
    label: "Experience",
    completed: false,
    completionPercent: 0,
  },
];

describe("CVBuilderSectionNav", () => {
  it("renders full labels and completion percentages when expanded", () => {
    render(
      <CVBuilderSectionNav
        sections={SAMPLE_SECTIONS}
        activeSection="contact"
        onSectionChange={() => {}}
      />,
    );

    expect(screen.getByText("Contact")).toBeInTheDocument();
    expect(screen.getByText("Summary")).toBeInTheDocument();
    expect(screen.getByText("Experience")).toBeInTheDocument();
    expect(screen.getByText("25%")).toBeInTheDocument();
  });

  it("hides labels and completion percentages in collapsed mode", () => {
    render(
      <CVBuilderSectionNav
        sections={SAMPLE_SECTIONS}
        activeSection="contact"
        onSectionChange={() => {}}
        collapsed
        onToggleCollapsed={() => {}}
      />,
    );

    // Visible label text should be absent in collapsed mode.
    expect(screen.queryByText("Summary")).not.toBeInTheDocument();
    expect(screen.queryByText("Experience")).not.toBeInTheDocument();
    expect(screen.queryByText("25%")).not.toBeInTheDocument();
    // The icon-only buttons still expose label + completion via aria-label.
    expect(
      screen.getByRole("button", { name: /Summary \(25% complete\)/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Contact \(complete\)/i }),
    ).toBeInTheDocument();
  });

  it("renders the expand/collapse toggle when onToggleCollapsed is provided", () => {
    const onToggle = vi.fn();
    render(
      <CVBuilderSectionNav
        sections={SAMPLE_SECTIONS}
        activeSection="contact"
        onSectionChange={() => {}}
        collapsed={false}
        onToggleCollapsed={onToggle}
      />,
    );

    const toggle = screen.getByRole("button", { name: /Collapse sections/i });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("toggle button reflects collapsed state via aria-pressed and label", () => {
    render(
      <CVBuilderSectionNav
        sections={SAMPLE_SECTIONS}
        activeSection="contact"
        onSectionChange={() => {}}
        collapsed
        onToggleCollapsed={() => {}}
      />,
    );

    const toggle = screen.getByRole("button", { name: /Expand sections/i });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
  });

  it("does not render the toggle button when onToggleCollapsed is omitted", () => {
    render(
      <CVBuilderSectionNav
        sections={SAMPLE_SECTIONS}
        activeSection="contact"
        onSectionChange={() => {}}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /Collapse sections/i }),
    ).not.toBeInTheDocument();
  });
});
