// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

globalThis.React = React;

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

// Mock fetch
vi.stubGlobal("fetch", vi.fn());

beforeEach(() => {
  vi.clearAllMocks();
});

const baseProps = {
  token: "invite_token_123",
  email: "teacher@school.edu",
  name: "Jane Doe",
  organizationName: "Lincoln High",
  expiresAt: new Date(Date.now() + 86400000).toISOString(),
  expired: false,
  revoked: false,
};

describe("InviteClient — SSO awareness", () => {
  it("shows password form when no SSO configs provided", async () => {
    const { InviteClient } = await import("@/app/auth/invite/[token]/InviteClient");
    render(<InviteClient {...baseProps} />);

    expect(screen.getByLabelText("Create password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /create account/i })).toBeInTheDocument();
  });

  it("shows SSO button alongside password form when SSO has passwordFallback", async () => {
    const { InviteClient } = await import("@/app/auth/invite/[token]/InviteClient");
    render(
      <InviteClient
        {...baseProps}
        ssoConfigs={[
          { id: "sso_1", provider: "GOOGLE_OIDC", enforceSSO: false, passwordFallback: true },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: /accept with google/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Create password")).toBeInTheDocument();
  });

  it("hides password form when SSO enforced without fallback", async () => {
    const { InviteClient } = await import("@/app/auth/invite/[token]/InviteClient");
    render(
      <InviteClient
        {...baseProps}
        ssoConfigs={[
          { id: "sso_1", provider: "GOOGLE_OIDC", enforceSSO: true, passwordFallback: false },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: /accept with google/i })).toBeInTheDocument();
    expect(screen.queryByLabelText("Create password")).not.toBeInTheDocument();
  });

  it("shows multiple SSO buttons when org has multiple providers", async () => {
    const { InviteClient } = await import("@/app/auth/invite/[token]/InviteClient");
    render(
      <InviteClient
        {...baseProps}
        ssoConfigs={[
          { id: "sso_1", provider: "GOOGLE_OIDC", enforceSSO: false, passwordFallback: true },
          { id: "sso_2", provider: "MICROSOFT_OIDC", enforceSSO: false, passwordFallback: true },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: /accept with google/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /accept with microsoft/i })).toBeInTheDocument();
  });

  it("still shows revoked message when invite is revoked regardless of SSO", async () => {
    const { InviteClient } = await import("@/app/auth/invite/[token]/InviteClient");
    render(
      <InviteClient
        {...baseProps}
        revoked={true}
        ssoConfigs={[
          { id: "sso_1", provider: "GOOGLE_OIDC", enforceSSO: true, passwordFallback: false },
        ]}
      />,
    );

    expect(screen.getByText(/this invitation has been revoked/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /accept with google/i })).not.toBeInTheDocument();
  });

  it("shows SSO-required message when enforceSSO", async () => {
    const { InviteClient } = await import("@/app/auth/invite/[token]/InviteClient");
    render(
      <InviteClient
        {...baseProps}
        ssoConfigs={[
          { id: "sso_1", provider: "GOOGLE_OIDC", enforceSSO: true, passwordFallback: false },
        ]}
      />,
    );

    expect(screen.getByText(/requires single sign-on/i)).toBeInTheDocument();
  });
});
