// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SpeechBackgroundImage } from "@/app/(dashboard)/speech/SpeechBackgroundImage";

globalThis.React = React;

const usePathnameMock = vi.fn(() => "/speech/overview");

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

describe("SpeechBackgroundImage", () => {
  beforeEach(() => {
    usePathnameMock.mockReset();
  });

  it("renders the speech coach background image only on /speech/overview", () => {
    usePathnameMock.mockReturnValue("/speech/overview");

    const { container } = render(<SpeechBackgroundImage />);
    const img = container.querySelector<HTMLElement>("[data-next-image]");

    expect(img).not.toBeNull();
    expect(img?.getAttribute("data-next-image")).toBe(
      "/images/speech-coach-bg.png",
    );
  });

  it("marks the decorative layer as aria-hidden and non-interactive", () => {
    usePathnameMock.mockReturnValue("/speech/overview");

    const { container } = render(<SpeechBackgroundImage />);
    const wrapper = container.firstElementChild;

    expect(wrapper).not.toBeNull();
    expect(wrapper).toHaveAttribute("aria-hidden", "true");
    expect(wrapper?.className).toContain("pointer-events-none");
  });

  it("renders nothing on the New Session tab", () => {
    usePathnameMock.mockReturnValue("/speech/new");

    const { container } = render(<SpeechBackgroundImage />);

    expect(container.firstChild).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("renders nothing on the History tab", () => {
    usePathnameMock.mockReturnValue("/speech/history");

    const { container } = render(<SpeechBackgroundImage />);

    expect(container.firstChild).toBeNull();
  });

  it("renders nothing on the Coach tab", () => {
    usePathnameMock.mockReturnValue("/speech/coach");

    const { container } = render(<SpeechBackgroundImage />);

    expect(container.firstChild).toBeNull();
  });

  it("renders nothing on unrelated routes", () => {
    usePathnameMock.mockReturnValue("/dashboard");

    const { container } = render(<SpeechBackgroundImage />);

    expect(container.firstChild).toBeNull();
  });
});
