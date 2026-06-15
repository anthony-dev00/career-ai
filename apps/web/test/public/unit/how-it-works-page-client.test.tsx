import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HowItWorksPageClient } from "@/app/(public)/how-it-works/HowItWorksPageClient";

globalThis.React = React;

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
  }) => React.createElement("a", { href, ...props }, children),
}));

vi.mock("motion/react", () => {
  const passthrough = (tag: keyof JSX.IntrinsicElements) => {
    const MockMotionComponent = ({
      children,
      ...props
    }: {
      children?: React.ReactNode;
    }) => {
      const {
        initial: _initial,
        whileInView: _whileInView,
        viewport: _viewport,
        transition: _transition,
        whileHover: _whileHover,
        whileTap: _whileTap,
        animate: _animate,
        exit: _exit,
        ...rest
      } = props as Record<string, unknown>;

      return React.createElement(tag, rest, children);
    };

    MockMotionComponent.displayName = `MockMotion(${tag})`;

    return MockMotionComponent;
  };

  return {
    motion: new Proxy(
      {},
      {
        get: (_target, key: string) =>
          passthrough(key as keyof JSX.IntrinsicElements),
      },
    ),
    AnimatePresence: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    useReducedMotion: () => true,
  };
});

describe("HowItWorksPageClient", () => {
  it("renders the journey card before the process cards without the intro header", () => {
    const markup = renderToStaticMarkup(<HowItWorksPageClient />);
    const journeyCardIndex = markup.indexOf("Upload &amp; Analyse Your Resume");
    const processIndex = markup.indexOf("The Process");

    expect(markup).toContain("Step 01");
    expect(markup).toContain("Start with your story");
    expect(markup).toContain("Upload &amp; Analyse Your Resume");
    expect(markup).not.toContain("Your Journey");
    expect(markup).not.toContain("Confidence Built Step by Step.");
    expect(processIndex).toBeGreaterThan(-1);
    expect(journeyCardIndex).toBeGreaterThan(-1);
    expect(journeyCardIndex).toBeLessThan(processIndex);
  });
});
