// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

globalThis.React = React;

const mocks = vi.hoisted(() => ({
  routerPush: vi.fn(),
  conversation: {
    startSession: vi.fn(() => Promise.resolve("conversation-1")),
    endSession: vi.fn(() => Promise.resolve()),
    changeInputDevice: vi.fn(() => Promise.resolve()),
    micMuted: false,
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.routerPush }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/image", () => ({
  default: ({
    alt,
    src,
    className,
  }: React.ImgHTMLAttributes<HTMLImageElement> & { src: string }) => (
    <span
      role="img"
      aria-label={alt ?? ""}
      className={className}
      data-next-image={src}
    />
  ),
}));

vi.mock("@elevenlabs/react", () => ({
  useConversation: () => mocks.conversation,
}));

vi.mock("@instructure/ui", () => ({
  Alert: ({ children }: { children: React.ReactNode }) => (
    <div role="alert">{children}</div>
  ),
}));

vi.mock("@/components/ui/mic-selector", () => ({
  MicSelector: () => <div data-testid="mic-selector" />,
}));

vi.mock("@/lib/env/public", () => ({
  publicEnv: () => "test-agent-id",
}));

import { InterviewSessionClient } from "@/components/interview/InterviewSessionClient";

describe("InterviewSessionClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ session: null }),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses the real centered Jamil photo in the interviewer card", () => {
    render(
      <InterviewSessionClient
        sessionId="session-1"
        initialCluster="Finance & Accounting"
        initialJobRole="Financial and Investment Analyst"
      />,
    );

    const image = screen.getByRole("img", { name: "Jamil Thorne" });

    expect(image).toHaveAttribute(
      "data-next-image",
      "/images/about/jamil-thorne.png",
    );
    expect(image).toHaveClass("object-center");
    expect(image.parentElement?.parentElement).toHaveClass(
      "flex",
      "justify-center",
    );
  });

  it("lets the interview page scroll instead of locking the shell to the viewport", () => {
    const { container } = render(
      <InterviewSessionClient
        sessionId="session-1"
        initialCluster="Finance & Accounting"
        initialJobRole="Financial and Investment Analyst"
      />,
    );

    const shell = container.firstElementChild;

    expect(shell).toHaveClass("flex", "min-h-0", "flex-col");
    expect(shell).not.toHaveClass("overflow-hidden");
    expect(shell).not.toHaveAttribute("style");
  });

  it("renders the current-question card with the STAR coaching scaffold", () => {
    render(
      <InterviewSessionClient
        sessionId="session-1"
        initialCluster="Finance & Accounting"
        initialJobRole="Financial and Investment Analyst"
      />,
    );

    // Eyebrow announces the STAR scaffold.
    expect(screen.getByText("Answer scaffold · STAR")).toBeInTheDocument();

    // Four chips, one per STAR letter.
    expect(screen.getByText("Situation")).toBeInTheDocument();
    expect(screen.getByText("Task")).toBeInTheDocument();
    expect(screen.getByText("Action")).toBeInTheDocument();
    expect(screen.getByText("Result")).toBeInTheDocument();

    // Pre-call status copy weaves in the real role (no stub fallback).
    const placeholders = screen.getAllByText(
      /Jamil will open with a question for Financial and Investment Analyst/,
    );
    expect(placeholders.length).toBeGreaterThanOrEqual(1);
  });

  it("shows the full job role pill without truncating the text", () => {
    render(
      <InterviewSessionClient
        sessionId="session-1"
        initialCluster="Finance & Accounting"
        initialJobRole="Financial and Investment Analyst"
      />,
    );

    const rolePill = screen.getByText("Financial and Investment Analyst");

    expect(rolePill).toHaveClass(
      "whitespace-normal",
      "break-words",
      "md:max-w-[24rem]",
    );
    expect(rolePill).not.toHaveClass("truncate");
    expect(rolePill).not.toHaveClass("max-w-[14rem]");
  });

  it("updates the elapsed timer every second for an in-progress session", async () => {
    const now = new Date("2026-05-12T12:20:40.000Z");
    const startedAt = new Date(now.getTime() - 20 * 60 * 1000 - 40 * 1000);
    vi.useFakeTimers();
    vi.setSystemTime(now);
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        session: {
          id: "session-1",
          startedAt: startedAt.toISOString(),
          endedAt: null,
          transcripts: [],
          metadata: {
            dynamicVariables: {
              cluster: "Finance & Accounting",
              job_role: "Financial and Investment Analyst",
            },
          },
        },
      }),
    });

    render(
      <InterviewSessionClient
        sessionId="session-1"
        initialCluster="Finance & Accounting"
        initialJobRole="Financial and Investment Analyst"
      />,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getAllByText("20:40").length).toBeGreaterThan(0);

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    expect(screen.getAllByText("20:41").length).toBeGreaterThan(0);
  });
});
