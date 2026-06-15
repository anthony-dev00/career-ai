// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CareerPathCard } from "@/components/dashboard/new-dashboard/career-path-card";

globalThis.React = React;

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next/image", () => ({
  default: ({
    alt,
    src,
  }: React.ImgHTMLAttributes<HTMLImageElement> & { src: string }) => (
    <span aria-label={alt} data-next-image={src} />
  ),
}));

describe("CareerPathCard", () => {
  it("renders the in-progress badge with a white right-side label when below 100%", () => {
    render(
      <CareerPathCard
        careerPath={{ cluster: "Tech", role: "Engineer", completionPct: 75 }}
      />,
    );

    const label = screen.getByText("In Progress");
    expect(label).toHaveClass("text-slate-700");
    expect(label).not.toHaveClass("text-white");
  });

  it("renders the badge fully green with white label text when 100% complete", () => {
    render(
      <CareerPathCard
        careerPath={{ cluster: "Tech", role: "Engineer", completionPct: 100 }}
      />,
    );

    const label = screen.getByText("Complete");
    expect(label).toHaveClass("text-white");
    expect(label).not.toHaveClass("text-slate-700");

    const badgeWrapper = label.parentElement;
    expect(badgeWrapper).not.toBeNull();
    expect(badgeWrapper!.className).toContain("from-green-500");
    expect(badgeWrapper!.className).toContain("to-green-700");
    expect(badgeWrapper!.className).toContain("border-green-500");
    expect(badgeWrapper!.className).not.toContain("bg-white");
  });

  it("clamps values above 100 so the completion state still applies", () => {
    render(
      <CareerPathCard
        careerPath={{ cluster: "Tech", role: "Engineer", completionPct: 140 }}
      />,
    );

    const label = screen.getByText("Complete");
    expect(label).toHaveClass("text-white");
  });
});
