// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRouterPush = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockRouterPush }),
}));

vi.mock("@/components/interview/StartTutorialButton", () => ({
  StartTutorialButton: () => <button type="button">Start Tutorial</button>,
}));

vi.mock("@/components/tour/ModuleTourWrapper", () => ({
  ModuleTourWrapper: () => null,
}));

import {
  HistoryClient,
  type HistoryRowData,
} from "@/app/(dashboard)/interview/(setup)/history/HistoryClient";

globalThis.React = React;

const baseRow: HistoryRowData = {
  id: "interview-session-1",
  rowNum: 1,
  clusterRoleLabel: "Leadership · Project Manager",
  cluster: "Leadership",
  role: "Project Manager",
  duration: "—",
  timestamp: "2026-05-12T04:00:00.000Z",
  createdDistance: "about 10 hours ago",
  roundedScore: null,
  scorePillColor: null,
  statusLabel: "In progress",
  statusVariant: "progress",
  transcriptCount: 0,
  canViewDetails: false,
};

function renderHistory(rows: HistoryRowData[]) {
  render(
    <HistoryClient
      rows={rows}
      totalRuns={rows.length}
      completedRuns={rows.filter((row) => row.statusVariant === "complete").length}
    />,
  );
}

describe("HistoryClient", () => {
  beforeEach(() => {
    mockRouterPush.mockClear();
  });

  it("continues an in-progress interview from the history action", async () => {
    const user = userEvent.setup();

    renderHistory([baseRow]);

    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(mockRouterPush).toHaveBeenCalledWith("/interview/interview-session-1");
  });

  it("keeps retry behavior for completed interviews", async () => {
    const user = userEvent.setup();
    const completedRow: HistoryRowData = {
      ...baseRow,
      id: "completed-session-1",
      statusLabel: "Complete",
      statusVariant: "complete",
      roundedScore: 82,
      scorePillColor: "success",
      duration: "6m 10s",
      canViewDetails: true,
    };

    renderHistory([completedRow]);

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(mockRouterPush).toHaveBeenCalledWith(
      "/interview/new?cluster=Leadership&role=Project+Manager",
    );
  });
});
