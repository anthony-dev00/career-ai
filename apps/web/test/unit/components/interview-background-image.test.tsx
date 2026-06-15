// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InterviewBackgroundImage } from "@/app/(dashboard)/interview/(setup)/InterviewBackgroundImage";

globalThis.React = React;

const usePathnameMock = vi.fn(() => "/interview/overview");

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

describe("InterviewBackgroundImage", () => {
  beforeEach(() => {
    usePathnameMock.mockReset();
  });

  it("renders the overview background image only on /interview/overview", () => {
    usePathnameMock.mockReturnValue("/interview/overview");

    const { container } = render(<InterviewBackgroundImage />);
    const img = container.querySelector<HTMLElement>("[data-next-image]");

    expect(img).not.toBeNull();
    expect(img?.getAttribute("data-next-image")).toBe(
      "/images/interview/overview-bg.png",
    );
  });

  it("marks the decorative layer as aria-hidden", () => {
    usePathnameMock.mockReturnValue("/interview/overview");

    const { container } = render(<InterviewBackgroundImage />);
    const wrapper = container.firstElementChild;

    expect(wrapper).not.toBeNull();
    expect(wrapper).toHaveAttribute("aria-hidden", "true");
    expect(wrapper?.className).toContain("pointer-events-none");
  });

  it("renders nothing on the New Session tab", () => {
    usePathnameMock.mockReturnValue("/interview/new");

    const { container } = render(<InterviewBackgroundImage />);

    expect(container.firstChild).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("renders nothing on the History tab", () => {
    usePathnameMock.mockReturnValue("/interview/history");

    const { container } = render(<InterviewBackgroundImage />);

    expect(container.firstChild).toBeNull();
  });

  it("renders nothing on unrelated routes", () => {
    usePathnameMock.mockReturnValue("/dashboard");

    const { container } = render(<InterviewBackgroundImage />);

    expect(container.firstChild).toBeNull();
  });
});
