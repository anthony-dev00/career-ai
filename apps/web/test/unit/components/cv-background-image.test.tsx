// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CVBackgroundImage } from "@/app/(dashboard)/cv/(setup)/CVBackgroundImage";

globalThis.React = React;

const usePathnameMock = vi.fn(() => "/cv/overview");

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

describe("CVBackgroundImage", () => {
  beforeEach(() => {
    usePathnameMock.mockReset();
  });

  it("renders the CV analysis background image only on /cv/overview", () => {
    usePathnameMock.mockReturnValue("/cv/overview");

    const { container } = render(<CVBackgroundImage />);
    const img = container.querySelector<HTMLElement>("[data-next-image]");

    expect(img).not.toBeNull();
    expect(img?.getAttribute("data-next-image")).toBe(
      "/images/cv-analysis-bg.png",
    );
  });

  it("marks the decorative layer as aria-hidden and non-interactive", () => {
    usePathnameMock.mockReturnValue("/cv/overview");

    const { container } = render(<CVBackgroundImage />);
    const wrapper = container.firstElementChild;

    expect(wrapper).not.toBeNull();
    expect(wrapper).toHaveAttribute("aria-hidden", "true");
    expect(wrapper?.className).toContain("pointer-events-none");
  });

  it("renders nothing on the New Session tab", () => {
    usePathnameMock.mockReturnValue("/cv/new");

    const { container } = render(<CVBackgroundImage />);

    expect(container.firstChild).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("renders nothing on the History tab", () => {
    usePathnameMock.mockReturnValue("/cv/history");

    const { container } = render(<CVBackgroundImage />);

    expect(container.firstChild).toBeNull();
  });

  it("renders nothing on the Templates tab", () => {
    usePathnameMock.mockReturnValue("/cv/templates");

    const { container } = render(<CVBackgroundImage />);

    expect(container.firstChild).toBeNull();
  });

  it("renders nothing on unrelated routes", () => {
    usePathnameMock.mockReturnValue("/dashboard");

    const { container } = render(<CVBackgroundImage />);

    expect(container.firstChild).toBeNull();
  });
});
