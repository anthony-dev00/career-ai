// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

globalThis.React = React;

describe("WizardNav", () => {
  it("places Back before Next and pushes Next to the right", async () => {
    const { WizardNav } = await import("@/components/wizard/WizardNav");

    render(<WizardNav nextLabel="Next" onBack={vi.fn()} onNext={vi.fn()} />);

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toHaveTextContent("Back");
    expect(buttons[1]).toHaveTextContent("Next");
    expect(buttons[1]).toHaveClass("ml-auto");
  });

  it("keeps the next button right-aligned when Back is hidden", async () => {
    const { WizardNav } = await import("@/components/wizard/WizardNav");

    render(<WizardNav canBack={false} nextLabel="Next" onNext={vi.fn()} />);

    expect(screen.queryByRole("button", { name: /back/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /next/i })).toHaveClass("ml-auto");
  });
});
