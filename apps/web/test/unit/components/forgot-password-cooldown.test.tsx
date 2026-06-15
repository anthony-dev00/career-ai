// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

globalThis.React = React;

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("ForgotPasswordClient — cooldown UI", () => {
  it("starts a 30s countdown after a successful send", async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const ForgotPasswordClient = (
      await import("@/app/(public)/auth/forgot-password/ForgotPasswordClient")
    ).default;
    render(<ForgotPasswordClient />);

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.click(screen.getByRole("button", { name: /send link/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /resend in \d+s/i }),
      ).toBeDisabled();
    });

    // Tick the countdown forward and confirm it decrements.
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /resend in 25s/i }),
      ).toBeInTheDocument();
    });
  });

  it("respects server-provided retryAfterSec on 429", async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          error: "cooldown",
          message: "Please wait 18 seconds before requesting another reset email.",
          retryAfterSec: 18,
        }),
        { status: 429 },
      ),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const ForgotPasswordClient = (
      await import("@/app/(public)/auth/forgot-password/ForgotPasswordClient")
    ).default;
    render(<ForgotPasswordClient />);

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.click(screen.getByRole("button", { name: /send link/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /resend in 18s/i }),
      ).toBeDisabled();
    });
  });

  it("re-enables the submit button once cooldown elapses", async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const ForgotPasswordClient = (
      await import("@/app/(public)/auth/forgot-password/ForgotPasswordClient")
    ).default;
    render(<ForgotPasswordClient />);

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.click(screen.getByRole("button", { name: /send link/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /resend in \d+s/i }),
      ).toBeDisabled();
    });

    // Elapse the full 30s window.
    act(() => {
      vi.advanceTimersByTime(30_000);
    });

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /send link/i }),
      ).not.toBeDisabled();
    });
  });
});
