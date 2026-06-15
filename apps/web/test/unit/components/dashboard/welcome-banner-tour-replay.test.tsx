// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WelcomeBanner } from "@/components/dashboard/new-dashboard/welcome-banner";
import { TourReplayProvider } from "@/components/tour/TourReplayContext";
import type { PathwayInfo } from "@/lib/dashboard/new-dashboard-types";

globalThis.React = React;

vi.mock("next/image", () => ({
  default: ({
    alt,
    src,
  }: React.ImgHTMLAttributes<HTMLImageElement> & { src: string }) => (
    <span aria-label={alt} data-next-image={src} />
  ),
}));

const pathway: PathwayInfo = {
  steps: [],
  completedCount: 2,
  inProgressCount: 1,
  toDoCount: 2,
  totalCount: 5,
  pct: 40,
  currentIndex: 3,
  nextStep: {
    key: "resume",
    index: 3,
    label: "Resume",
    status: "current",
    href: "/cv",
    meta: "Next",
    accent: "blue",
    ctaLabel: "Start",
  },
  nextTitle: "Resume",
  nextCtaLabel: "Start",
};

describe("WelcomeBanner", () => {
  it("starts the dashboard tour when the replay control is clicked", () => {
    const startDashboardTour = vi.fn();

    render(
      <TourReplayProvider
        value={{ isDashboardTourActive: false, startDashboardTour }}
      >
        <WelcomeBanner
          userName="Jordan Student"
          userImage={null}
          pathway={pathway}
          bannerStats={{
            streakDays: 3,
            thornePoints: 1200,
            weeklySessions: 4,
            bestScore: 91,
          }}
        />
      </TourReplayProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Replay dashboard tour" }));

    expect(startDashboardTour).toHaveBeenCalledTimes(1);
  });
});
