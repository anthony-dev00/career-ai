// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockGetSession = vi.fn();
vi.mock("@/lib/auth/client", () => ({
  getSession: (...args: unknown[]) => mockGetSession(...args),
}));

type Listener = (snapshot: Record<string, unknown>) => void;
let activeListener: Listener | null = null;

const mockUnsubscribe = vi.fn();
const mockSubscribeToSpeechAnalysis = vi.fn(
  (_sessionId: string, onData?: Listener) => {
    if (onData) activeListener = onData;
    return mockUnsubscribe;
  },
);

vi.mock("@/lib/speech/sseManager", () => ({
  subscribeToSpeechAnalysis: (...args: Parameters<typeof mockSubscribeToSpeechAnalysis>) =>
    mockSubscribeToSpeechAnalysis(...args),
}));

const mockFetch = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", mockFetch);

function emitSnapshot(snapshot: Record<string, unknown>) {
  act(() => {
    activeListener?.(snapshot);
  });
}

describe("useSpeechAnalysis", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.clearAllMocks();
    activeListener = null;
    mockGetSession.mockResolvedValue({ jwt: "jwt-token" });
    mockFetch.mockReset();
    process.env.NEXT_PUBLIC_BACKEND_URL = "http://localhost:8000";
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not reconnect after a final_result closes the stream", async () => {
    const { useSpeechAnalysis } = await import("@/hooks/useSpeechAnalysis");
    const { result } = renderHook(() => useSpeechAnalysis("session-123"));

    await waitFor(() => {
      expect(mockSubscribeToSpeechAnalysis).toHaveBeenCalledTimes(1);
    });

    emitSnapshot({
      event_type: "final_result",
      data: {
        stage: "completed",
        message: "Speech analysis completed",
        progress: 100,
        analysis_ready: true,
        result: { summary: "done" },
      },
      timestamp: "2026-04-21T12:42:53.814Z",
    });

    await waitFor(() => {
      expect(result.current.data?.event_type).toBe("final_result");
    });

    act(() => {
      vi.advanceTimersByTime(600);
    });

    // subscribeToSpeechAnalysis should only have been called once — no reconnect
    expect(mockSubscribeToSpeechAnalysis).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
  });

  it("hydrates saved results when the stream reports a transient finalization error", async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          analysis_data: {
            result: { summary: "saved report" },
            analysisResult: { wpm: 145 },
          },
          progress_stage: "completed",
          progress_percent: 100,
        }),
        { status: 200 },
      ),
    );

    const { useSpeechAnalysis } = await import("@/hooks/useSpeechAnalysis");
    const { result } = renderHook(() => useSpeechAnalysis("session-123"));

    await waitFor(() => {
      expect(mockSubscribeToSpeechAnalysis).toHaveBeenCalledTimes(1);
    });

    emitSnapshot({
      event_type: "error",
      error: "Speech analysis completed but results were not finalized",
      data: {
        error: "Speech analysis completed but results were not finalized",
        message: "Speech analysis finished, but the final results were not persisted.",
      },
      timestamp: "2026-04-21T12:42:53.860Z",
    });

    await waitFor(() => {
      expect(result.current.data?.event_type).toBe("final_result");
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "/api/speech/sessions/session-123/results",
      { credentials: "include" },
    );
    expect(result.current.data?.analysis_ready).toBe(true);
    expect(result.current.data?.result).toEqual({ summary: "saved report" });
    expect(result.current.error).toBeNull();
  });
});
