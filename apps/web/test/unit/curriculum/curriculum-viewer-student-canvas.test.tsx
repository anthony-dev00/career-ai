// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";

import { CurriculumViewer } from "@/components/curriculum/editor/CurriculumViewer";

globalThis.React = React;

const minimalPlate: unknown[] = [
  { type: "p", children: [{ text: "Hello curriculum body." }] },
];

describe("CurriculumViewer student Canvas layout", () => {
  it("exposes student test id and readable-width canvas body classes", () => {
    render(<CurriculumViewer content={minimalPlate} variant="student" />);

    const root = screen.getByTestId("curriculum-viewer-student");
    expect(root).toBeInTheDocument();
    expect(root.className).toMatch(/max-w-3xl/);
    expect(root.className).toMatch(/mx-auto/);
    expect(root.className).toMatch(/leading-8/);
  });

  it("does not set student test id for default variant", () => {
    render(<CurriculumViewer content={minimalPlate} variant="default" />);

    expect(screen.queryByTestId("curriculum-viewer-student")).not.toBeInTheDocument();
  });
});
