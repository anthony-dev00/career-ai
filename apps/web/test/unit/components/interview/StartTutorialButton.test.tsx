// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

globalThis.React = React;

const mockFetch = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function importButton() {
  const { StartTutorialButton } = await import(
    "@/components/interview/StartTutorialButton"
  );
  return StartTutorialButton;
}

describe("StartTutorialButton", () => {
  it("renders with correct text and icon", async () => {
    const StartTutorialButton = await importButton();
    render(<StartTutorialButton moduleId="interview" />);

    const button = screen.getByTestId("start-tutorial-button");
    expect(button).toBeInTheDocument();
    expect(button).toHaveTextContent("Start Tutorial");
    expect(button).not.toBeDisabled();
  });

  it("calls API and reloads on click", async () => {
    const mockReload = vi.fn();
    Object.defineProperty(window, "location", {
      value: { reload: mockReload },
      writable: true,
    });

    mockFetch.mockResolvedValueOnce({ ok: true });

    const StartTutorialButton = await importButton();
    render(<StartTutorialButton moduleId="interview" />);

    fireEvent.click(screen.getByTestId("start-tutorial-button"));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/tour/complete",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: expect.stringContaining("interview"),
        })
      );
    });

    const requestBody = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(requestBody).toEqual({
      moduleId: "interview",
      completed: false,
    });

    expect(mockReload).toHaveBeenCalled();
  });

  it("calls onStart callback when provided", async () => {
    const mockOnStart = vi.fn();
    mockFetch.mockResolvedValueOnce({ ok: true });

    const StartTutorialButton = await importButton();
    render(<StartTutorialButton moduleId="interview" onStart={mockOnStart} />);

    fireEvent.click(screen.getByTestId("start-tutorial-button"));

    await waitFor(() => {
      expect(mockOnStart).toHaveBeenCalled();
    });
  });

  it("shows loading state while API call is in progress", async () => {
    mockFetch.mockImplementation(() => new Promise(() => {}));

    const StartTutorialButton = await importButton();
    render(<StartTutorialButton moduleId="interview" />);

    fireEvent.click(screen.getByTestId("start-tutorial-button"));

    await waitFor(() => {
      const button = screen.getByTestId("start-tutorial-button");
      expect(button).toHaveTextContent("Loading...");
      expect(button).toBeDisabled();
    });
  });

  it("handles API errors gracefully", async () => {
    const mockReload = vi.fn();
    Object.defineProperty(window, "location", {
      value: { reload: mockReload },
      writable: true,
    });

    mockFetch.mockRejectedValueOnce(new Error("Network error"));

    const StartTutorialButton = await importButton();
    render(<StartTutorialButton moduleId="interview" />);

    fireEvent.click(screen.getByTestId("start-tutorial-button"));

    await waitFor(() => {
      const button = screen.getByTestId("start-tutorial-button");
      expect(button).not.toBeDisabled();
    });

    // Silently fails — no reload on error
    expect(mockReload).not.toHaveBeenCalled();
  });

  it("uses the provided moduleId in the API call", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true });

    const StartTutorialButton = await importButton();
    render(<StartTutorialButton moduleId="cv-analysis" />);

    fireEvent.click(screen.getByTestId("start-tutorial-button"));

    await waitFor(() => {
      const requestBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(requestBody.moduleId).toBe("cv-analysis");
    });
  });
});
