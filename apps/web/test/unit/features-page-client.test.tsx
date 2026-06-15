// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import FeaturesPageClient from "@/app/(public)/features/FeaturesPageClient";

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

vi.mock("motion/react", () => {
  const stripMotionProps = (
    props: React.HTMLAttributes<HTMLElement> & {
      children?: React.ReactNode;
      initial?: unknown;
      whileInView?: unknown;
      viewport?: unknown;
      transition?: unknown;
    },
  ) => {
    const {
      initial: _initial,
      whileInView: _whileInView,
      viewport: _viewport,
      transition: _transition,
      ...domProps
    } = props;
    return domProps;
  };

  const motion = new Proxy(
    {},
    {
      get: (_, tag: string) =>
        ({
          children,
          ...props
        }: React.HTMLAttributes<HTMLElement> & { children?: React.ReactNode }) =>
          React.createElement(tag, stripMotionProps(props), children),
    },
  );

  return { motion };
});

describe("FeaturesPageClient", () => {
  it("does not advertise unsupported job placement services", () => {
    render(<FeaturesPageClient />);

    expect(screen.queryByText("Job Placement Services")).not.toBeInTheDocument();
  });

  it("does not render the removed Employment Services feature card", () => {
    render(<FeaturesPageClient />);

    expect(screen.queryByText("Employment Services")).not.toBeInTheDocument();
  });
});
