import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AboutPageClient } from "@/app/(public)/about/AboutPageClient";

globalThis.React = React;

vi.mock("next/image", () => ({
  default: ({
    alt = "",
    src = "",
    fill: _fill,
    ...props
  }: Record<string, unknown>) => React.createElement("img", { alt, src, ...props }),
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
    const MockMotionComponent = ({ children, ...props }: { children?: React.ReactNode }) => {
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
        get: (_target, key: string) => passthrough(key as keyof JSX.IntrinsicElements),
      },
    ),
    AnimatePresence: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    useReducedMotion: () => true,
  };
});

describe("AboutPageClient", () => {
  it("renders the key public about sections and carousel controls", () => {
    const markup = renderToStaticMarkup(<AboutPageClient />);

    expect(markup).toContain("Why Choose");
    expect(markup).toContain("Empowering the Next Generation of");
    expect(markup).toContain("What Educators");
    expect(markup).toContain("Founder &amp; CEO");
    expect(markup).toContain('id="testimonial-scroll"');
    expect(markup).toContain('aria-label="Scroll left"');
    expect(markup).toContain('aria-label="Scroll right"');
  });
});
