// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor, screen, act } from "@testing-library/react";
import {
  TourStatusProvider,
  useTourStatus,
} from "@/components/tour/TourStatusProvider";

globalThis.React = React;

const mockFetch = vi.fn();

function Consumer() {
  const status = useTourStatus();
  return (
    <div>
      <span data-testid="page-completed">{String(status.page.completed)}</span>
      <span data-testid="page-step">{status.page.currentStep}</span>
      <span data-testid="interview-completed">
        {String(status.modules.interview?.completed ?? "missing")}
      </span>
    </div>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", mockFetch);
});

describe("<TourStatusProvider />", () => {
  it("fetches /api/tour/status once for page + each declared module", async () => {
    mockFetch.mockImplementation((url: string) => {
      if (typeof url === "string" && url.includes("moduleId=interview")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ completed: false, currentStep: 2 }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ completed: false, currentStep: 3 }),
      });
    });

    render(
      <TourStatusProvider moduleIds={["interview"]}>
        <Consumer />
      </TourStatusProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("page-step").textContent).toBe("3");
    });
    expect(screen.getByTestId("interview-completed").textContent).toBe("false");

    const urls = mockFetch.mock.calls.map((c) => c[0] as string);
    expect(urls).toContain("/api/tour/status");
    expect(urls).toContain("/api/tour/status?moduleId=interview");
  });

  it("falls back to completed=true when fetch fails", async () => {
    mockFetch.mockRejectedValue(new Error("network down"));

    render(
      <TourStatusProvider moduleIds={[]}>
        <Consumer />
      </TourStatusProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("page-completed").textContent).toBe("true");
    });
  });

  it("setOptimistic patches state without re-fetching", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ completed: false, currentStep: 1 }),
    });

    function Patcher() {
      const status = useTourStatus();
      return (
        <button
          onClick={() =>
            status.setOptimistic({
              page: { completed: false, currentStep: 5 },
            })
          }
        >
          patch
        </button>
      );
    }

    render(
      <TourStatusProvider moduleIds={[]}>
        <Consumer />
        <Patcher />
      </TourStatusProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("page-step").textContent).toBe("1");
    });

    const callsBefore = mockFetch.mock.calls.length;
    act(() => {
      screen.getByText("patch").click();
    });

    expect(screen.getByTestId("page-step").textContent).toBe("5");
    expect(mockFetch.mock.calls.length).toBe(callsBefore);
  });
});
