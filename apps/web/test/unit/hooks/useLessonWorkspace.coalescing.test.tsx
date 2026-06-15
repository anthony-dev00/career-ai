// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { useLessonWorkspaceQuery } from "@/hooks/curriculum/useLessonWorkspace";

/**
 * Regression test for the per-step journal save race fixed in the
 * second code-review pass. Two `saveActivityJournal` calls in the same
 * debounce window must coalesce into ONE PUT containing both keys —
 * the previous one-timer-per-stepKey scheme could fire two parallel
 * mutations and TCP-reorder them, dropping whichever request arrived
 * last that didn't include the other key.
 */
describe("useLessonWorkspaceQuery.saveActivityJournal coalescing", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function wrapper({ children }: { children: React.ReactNode }) {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return React.createElement(
      QueryClientProvider,
      { client },
      children,
    );
  }

  it("issues a single PUT with both stepKeys when two saves land in the same window", async () => {
    // Mock fetch: GET returns empty workspace; PUT echoes what was sent.
    const fetchMock = vi.fn(async (input: RequestInfo, init?: RequestInit) => {
      const url = typeof input === "string" ? input : (input as Request).url;
      const method = (init?.method ?? "GET").toUpperCase();
      if (method === "GET") {
        return new Response(JSON.stringify({ data: null }), { status: 200 });
      }
      // PUT — echo the body back so the cache reflects it.
      const sent = init?.body ? JSON.parse(init.body as string) : {};
      return new Response(
        JSON.stringify({
          data: {
            journalContent: null,
            activityJournals: sent.activityJournals ?? null,
            assessmentResponses: null,
            goalPlanData: null,
            activitySteps: null,
            careerSearchHistory: null,
            financialPlanData: null,
            updatedAt: new Date().toISOString(),
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const { result } = renderHook(
      () => useLessonWorkspaceQuery("class-1", "lesson-A"),
      { wrapper },
    );

    // Two saves to DIFFERENT stepKeys, well within the 5s window.
    act(() => {
      result.current.saveActivityJournal("plate-step-1", { text: "alpha" });
    });
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    act(() => {
      result.current.saveActivityJournal("plate-step-2", { text: "beta" });
    });

    // Window expires.
    await act(async () => {
      vi.advanceTimersByTime(5_001);
      // Let microtasks drain (fetch is async).
      await Promise.resolve();
    });

    const putCalls = fetchMock.mock.calls.filter(([, init]) => {
      const method = (init as RequestInit | undefined)?.method;
      return method && method.toUpperCase() === "PUT";
    });
    expect(putCalls.length).toBe(1);
    const body = JSON.parse(
      (putCalls[0][1] as RequestInit).body as string,
    ) as { activityJournals: Record<string, unknown> };
    expect(body.activityJournals).toEqual({
      "plate-step-1": { text: "alpha" },
      "plate-step-2": { text: "beta" },
    });
  });
});
