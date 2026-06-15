// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { BuilderHistoryRecord } from "@/lib/cv/builderHistory.types";

globalThis.React = React;

const mockListBuilderHistory = vi.fn();
const mockDeleteBuilderHistory = vi.fn();

vi.mock("@/lib/cv/builderHistory", () => ({
  listBuilderHistory: (...args: Parameters<typeof mockListBuilderHistory>) =>
    mockListBuilderHistory(...args),
  deleteBuilderHistory: (...args: Parameters<typeof mockDeleteBuilderHistory>) =>
    mockDeleteBuilderHistory(...args),
}));

const serverDraft: BuilderHistoryRecord = {
  sessionId: "server-session",
  createdAt: "2026-05-08T10:00:00.000Z",
  updatedAt: "2026-05-09T10:00:00.000Z",
  templateId: "modern",
  title: "Backend Resume",
  sectionCompletion: { summary: 100, skills: 50 },
};

describe("ClientCVBuilderHistory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListBuilderHistory.mockResolvedValue([serverDraft]);
    mockDeleteBuilderHistory.mockResolvedValue(undefined);
  });

  it("renders server-backed builder history entries", async () => {
    const { ClientCVBuilderHistory } = await import(
      "@/app/(dashboard)/cv-builder/history/ClientCVBuilderHistory"
    );

    render(<ClientCVBuilderHistory />);

    expect(await screen.findByText("Backend Resume")).toBeInTheDocument();
    expect(screen.getByText("Total: 1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /resume/i })).toHaveAttribute(
      "href",
      "/cv-builder/server-session",
    );
  });

  it("deletes a backend-backed entry and reloads history", async () => {
    const user = userEvent.setup();
    const { ClientCVBuilderHistory } = await import(
      "@/app/(dashboard)/cv-builder/history/ClientCVBuilderHistory"
    );

    render(<ClientCVBuilderHistory />);

    await screen.findByText("Backend Resume");
    await user.click(screen.getByRole("button", { name: "Delete build Backend Resume" }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => {
      expect(mockDeleteBuilderHistory).toHaveBeenCalledWith("server-session");
    });
    expect(mockListBuilderHistory).toHaveBeenCalledTimes(2);
  });
});
