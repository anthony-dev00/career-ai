// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

globalThis.React = React;

// Mock next/navigation
const mockReplace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

// Mock next/image
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const { priority: _priority, ...rest } = props;
    return <img {...rest} />;
  },
}));

// Mock next/link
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

// Mock react-hot-toast
vi.mock("react-hot-toast", () => ({ default: vi.fn() }));

// Mock signIn
const mockSignIn = vi.fn();
vi.mock("@/lib/auth/client", () => ({
  signIn: (...args: unknown[]) => mockSignIn(...args),
}));

// Mock global fetch for discovery
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

beforeEach(() => {
  vi.clearAllMocks();
  mockFetch.mockResolvedValue(
    new Response(JSON.stringify({ ssoRequired: false }), { status: 200 }),
  );
});

describe("SignInClient — SSO Detection", () => {
  it("calls discovery endpoint on email blur", async () => {
    const user = userEvent.setup();
    const SignInClient = (
      await import("@/app/(public)/auth/signin/SignInClient")
    ).default;
    render(<SignInClient />);

    const emailInput = screen.getByPlaceholderText("jane@example.com");
    await user.type(emailInput, "teacher@school.edu");
    fireEvent.blur(emailInput);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/auth/discover",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ email: "teacher@school.edu" }),
        }),
      );
    });
  });

  it("shows SSO button when domain has SSO with password fallback", async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          ssoRequired: true,
          provider: "GOOGLE_OIDC",
          ssoConfigId: "sso_1",
          orgName: "Lincoln High",
          passwordFallback: true,
          enforceSSO: false,
        }),
        { status: 200 },
      ),
    );

    const user = userEvent.setup();
    const SignInClient = (
      await import("@/app/(public)/auth/signin/SignInClient")
    ).default;
    render(<SignInClient />);

    const emailInput = screen.getByPlaceholderText("jane@example.com");
    await user.type(emailInput, "teacher@school.edu");
    fireEvent.blur(emailInput);

    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: /continue with google/i }),
      ).toBeInTheDocument();
    });
    // Password form should still be visible
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
  });

  it("hides password field when SSO enforced without fallback", async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          ssoRequired: true,
          provider: "GOOGLE_OIDC",
          ssoConfigId: "sso_1",
          orgName: "Lincoln High",
          passwordFallback: false,
          enforceSSO: true,
        }),
        { status: 200 },
      ),
    );

    const user = userEvent.setup();
    const SignInClient = (
      await import("@/app/(public)/auth/signin/SignInClient")
    ).default;
    render(<SignInClient />);

    const emailInput = screen.getByPlaceholderText("jane@example.com");
    await user.type(emailInput, "teacher@school.edu");
    fireEvent.blur(emailInput);

    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: /continue with google/i }),
      ).toBeInTheDocument();
    });
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  });

  it("does not call discovery for incomplete email (no @ sign)", async () => {
    const user = userEvent.setup();
    const SignInClient = (
      await import("@/app/(public)/auth/signin/SignInClient")
    ).default;
    render(<SignInClient />);

    const emailInput = screen.getByPlaceholderText("jane@example.com");
    await user.type(emailInput, "incomplete");
    fireEvent.blur(emailInput);

    expect(mockFetch).not.toHaveBeenCalledWith(
      "/api/auth/discover",
      expect.anything(),
    );
  });

  it("shows 'no account' banner and hides password form when userExists=false", async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({ ssoRequired: false, userExists: false }),
        { status: 200 },
      ),
    );

    const user = userEvent.setup();
    const SignInClient = (
      await import("@/app/(public)/auth/signin/SignInClient")
    ).default;
    render(<SignInClient />);

    const emailInput = screen.getByPlaceholderText("jane@example.com");
    await user.type(emailInput, "missing@example.com");
    fireEvent.blur(emailInput);

    await waitFor(() => {
      expect(
        screen.getByText(/couldn't find an account with that email/i),
      ).toBeInTheDocument();
    });
    // No point showing password field for a non-existent account.
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  });

  it("shows password form when userExists=true and no SSO", async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({ ssoRequired: false, userExists: true }),
        { status: 200 },
      ),
    );

    const user = userEvent.setup();
    const SignInClient = (
      await import("@/app/(public)/auth/signin/SignInClient")
    ).default;
    render(<SignInClient />);

    const emailInput = screen.getByPlaceholderText("jane@example.com");
    await user.type(emailInput, "real@example.com");
    fireEvent.blur(emailInput);

    await waitFor(() => {
      expect(screen.getByLabelText("Password")).toBeInTheDocument();
    });
    expect(
      screen.queryByText(/couldn't find an account with that email/i),
    ).not.toBeInTheDocument();
  });

  it("shows org name when SSO detected", async () => {
    mockFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          ssoRequired: true,
          provider: "GOOGLE_OIDC",
          ssoConfigId: "sso_1",
          orgName: "Lincoln High",
          passwordFallback: true,
          enforceSSO: false,
        }),
        { status: 200 },
      ),
    );

    const user = userEvent.setup();
    const SignInClient = (
      await import("@/app/(public)/auth/signin/SignInClient")
    ).default;
    render(<SignInClient />);

    const emailInput = screen.getByPlaceholderText("jane@example.com");
    await user.type(emailInput, "teacher@school.edu");
    fireEvent.blur(emailInput);

    await waitFor(() => {
      expect(screen.getByText("Lincoln High")).toBeInTheDocument();
    });
  });
});
