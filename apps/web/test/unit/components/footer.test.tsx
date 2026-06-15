// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Footer } from "@/components/Footer";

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

describe("Footer", () => {
  it("renders the updated company description", () => {
    render(<Footer />);

    expect(
      screen.getByText(
        /MyThorneAI is a comprehensive career readiness platform that combines structured curriculum, hands-on skill development, and career coaching tools to help individuals build interview readiness, strengthen communication, and gain real-world workplace confidence\./i,
      ),
    ).toBeInTheDocument();
  });

  it("does not render the removed Employment Services footer link", () => {
    render(<Footer />);

    expect(screen.queryByRole("heading", { name: "Services" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Employment Services" })).not.toBeInTheDocument();
  });
});
