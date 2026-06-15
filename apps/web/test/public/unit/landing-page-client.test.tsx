import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LandingPageClient } from "@/app/(public)/LandingPageClient";

globalThis.React = React;

vi.mock("next/image", () => ({
  default: ({
    alt = "",
    src = "",
    fill: _fill,
    priority: _priority,
    ...props
  }: Record<string, unknown>) =>
    React.createElement("img", { alt, src, ...props }),
}));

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
  };
});

describe("LandingPageClient", () => {
  it("renders the desktop pills with stable slots and separate animated overlays", () => {
    const markup = renderToStaticMarkup(<LandingPageClient />);

    expect(markup).toContain("Career Pathways");
    expect(markup).toContain("Technology");
    expect(markup).toContain("Arts &amp; Media");
    expect(markup).not.toContain("Employment Services");
    expect(markup).toContain("lg:flex-wrap lg:justify-center lg:gap-0");
    expect(markup).toContain("lg:-ml-10");
    expect(markup).toContain('aria-hidden="true"');
  });
});
