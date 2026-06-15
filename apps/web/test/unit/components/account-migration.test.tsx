// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";

globalThis.React = React;

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

// Mock signOut
const mockSignOut = vi.fn();
vi.mock("@/lib/auth/client", () => ({
  signOut: (...args: unknown[]) => mockSignOut(...args),
}));

// Mock fetch
const mockFetch = vi.fn();
globalThis.fetch = mockFetch as unknown as typeof fetch;

// Mock toast
vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("AccountMigrationCard", () => {
  it("renders the leave organization section", async () => {
    const { AccountMigrationCard } = await import(
      "@/components/settings/account-migration-card"
    );

    render(<AccountMigrationCard orgName="Test School" />);

    expect(screen.getByText(/leaving this organization/i)).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(/personal.*email/i),
    ).toBeInTheDocument();
  });

  it("disables button when email is empty", async () => {
    const { AccountMigrationCard } = await import(
      "@/components/settings/account-migration-card"
    );

    render(<AccountMigrationCard orgName="Test School" />);

    const button = screen.getByRole("button", { name: /leave organization/i });
    expect(button).toBeDisabled();
  });

  it("opens confirmation dialog when email is entered and button clicked", async () => {
    const { AccountMigrationCard } = await import(
      "@/components/settings/account-migration-card"
    );

    render(<AccountMigrationCard orgName="Test School" />);

    const emailInput = screen.getByPlaceholderText(/personal.*email/i);
    fireEvent.change(emailInput, { target: { value: "me@personal.com" } });

    const button = screen.getByRole("button", { name: /leave organization/i });
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText(/remove you from/i)).toBeInTheDocument();
    });
  });

  it("calls API and signs out on successful migration", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          success: true,
          migrated: true,
          message: "Done",
        }),
    });

    const { AccountMigrationCard } = await import(
      "@/components/settings/account-migration-card"
    );

    render(<AccountMigrationCard orgName="Test School" />);

    const emailInput = screen.getByPlaceholderText(/personal.*email/i);
    fireEvent.change(emailInput, { target: { value: "me@personal.com" } });

    const leaveButton = screen.getByRole("button", {
      name: /leave organization/i,
    });
    fireEvent.click(leaveButton);

    // Wait for dialog, then click confirm
    await waitFor(() => {
      expect(screen.getByText(/remove you from/i)).toBeInTheDocument();
    });

    const confirmButton = screen.getByRole("button", {
      name: /confirm.*leave/i,
    });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/user/migrate",
        expect.objectContaining({
          method: "POST",
        }),
      );
    });

    await waitFor(
      () => {
        expect(mockSignOut).toHaveBeenCalledWith({
          callbackUrl: "/auth/signin",
        });
      },
      { timeout: 5000 },
    );
  });
});
