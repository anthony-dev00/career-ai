// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PublicFaqSection } from "@/components/public/PublicFaqSection";
import {
  sharedFaqItems,
  type PublicFaqItem,
} from "@/components/public/sharedFaqItems";

globalThis.React = React;

const testItems: readonly PublicFaqItem[] = sharedFaqItems.slice(0, 2);

describe("PublicFaqSection", () => {
  it("renders collapsed items and reveals one answer at a time", async () => {
    const user = userEvent.setup();

    render(
      <PublicFaqSection
        items={testItems}
        badge="Got Questions?"
        title={
          <>
            Frequently Asked <span>Questions?</span>
          </>
        }
        iconVariant="plus"
      />,
    );

    const firstTrigger = screen.getByRole("button", {
      name: /what is mythorneai\?/i,
    });
    const secondTrigger = screen.getByRole("button", {
      name: /what standards is it aligned to\?/i,
    });

    expect(firstTrigger).toHaveAttribute("aria-expanded", "false");
    expect(secondTrigger).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByText(/career readiness, transition services/i),
    ).not.toBeInTheDocument();

    await user.click(firstTrigger);

    expect(firstTrigger).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText(/career readiness, transition services/i),
    ).toBeVisible();

    await user.click(secondTrigger);

    expect(firstTrigger).toHaveAttribute("aria-expanded", "false");
    expect(secondTrigger).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.queryByText(/career readiness, transition services/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/teks \(texas essential knowledge and skills\)/i),
    ).toBeVisible();
  });
});
