import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
  prisma: {
    interviewSession: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mocks.redirect(url),
}));

vi.mock("@thorneai/db", () => ({
  InterviewStatus: {
    created: "created",
    active: "active",
    completed: "completed",
    errored: "errored",
  },
}));

vi.mock("@/lib/auth/server", () => ({
  getServerSession: () => mocks.getServerSession(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mocks.prisma,
}));

vi.mock("@/components/interview/InterviewSessionClient", () => ({
  InterviewSessionClient: () => null,
}));

import InterviewSessionPage from "@/app/(dashboard)/interview/[id]/page";

const SESSION = { user: { id: "user-1" } };

function makeProps(
  searchParams: Record<string, string | string[] | undefined> = {},
) {
  return {
    params: Promise.resolve({ id: "interview-session-1" }),
    searchParams: Promise.resolve(searchParams),
  };
}

function makeInterviewRecord(
  overrides: Partial<{
    id: string;
    status: string;
    conversationId: string | null;
    endedAt: Date | null;
    _count: { transcripts: number; scores: number; webhookEvents: number };
  }> = {},
) {
  return {
    id: "interview-session-1",
    status: "active",
    conversationId: "conversation-1",
    endedAt: null,
    _count: { transcripts: 1, scores: 0, webhookEvents: 1 },
    ...overrides,
  };
}

describe("InterviewSessionPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("React", React);
    mocks.getServerSession.mockResolvedValue(SESSION);
    mocks.prisma.interviewSession.findFirst.mockResolvedValue(
      makeInterviewRecord(),
    );
  });

  it("opens the session workspace for an active in-progress session", async () => {
    const result = await InterviewSessionPage(makeProps());
    const element = result as { props: { sessionId: string } };

    expect(element.props.sessionId).toBe("interview-session-1");
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.prisma.interviewSession.update).not.toHaveBeenCalled();
  });

  it("redirects completed sessions to the overview", async () => {
    mocks.prisma.interviewSession.findFirst.mockResolvedValue(
      makeInterviewRecord({
        status: "completed",
        endedAt: new Date("2026-05-12T12:00:00.000Z"),
      }),
    );

    await expect(InterviewSessionPage(makeProps())).rejects.toMatchObject({
      url: "/interview/interview-session-1/results",
    });
    expect(mocks.prisma.interviewSession.update).not.toHaveBeenCalled();
  });

  it("finalizes ended active sessions before redirecting to results", async () => {
    mocks.prisma.interviewSession.findFirst.mockResolvedValue(
      makeInterviewRecord({
        status: "active",
        endedAt: new Date("2026-05-12T12:00:00.000Z"),
      }),
    );

    await expect(InterviewSessionPage(makeProps())).rejects.toMatchObject({
      url: "/interview/interview-session-1/results",
    });
    expect(mocks.prisma.interviewSession.update).toHaveBeenCalledWith({
      where: { id: "interview-session-1" },
      data: { status: "completed" },
    });
  });
});
