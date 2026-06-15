// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useDomReady } from "@/components/tour/useDomReady";

globalThis.React = React;

describe("useDomReady", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reports ready=true once all selectors resolve", async () => {
    const { result } = renderHook(() =>
      useDomReady(["[data-tour='target']"], { enabled: true, timeoutMs: 1000 }),
    );

    expect(result.current.ready).toBe(false);
    expect(result.current.timedOut).toBe(false);

    act(() => {
      const el = document.createElement("div");
      el.setAttribute("data-tour", "target");
      document.body.appendChild(el);
    });

    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.missing).toEqual([]);
  });

  it("reports timedOut=true with missing selectors after timeoutMs", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = renderHook(() =>
      useDomReady(["[data-tour='never-here']"], { enabled: true, timeoutMs: 200 }),
    );

    await act(async () => {
      vi.advanceTimersByTime(250);
    });

    await waitFor(() => expect(result.current.timedOut).toBe(true));
    expect(result.current.ready).toBe(false);
    expect(result.current.missing).toEqual(["[data-tour='never-here']"]);
  });

  it("does nothing when enabled=false", async () => {
    const { result } = renderHook(() =>
      useDomReady(["[data-tour='target']"], { enabled: false, timeoutMs: 1000 }),
    );
    expect(result.current.ready).toBe(false);
    expect(result.current.timedOut).toBe(false);
  });
});
