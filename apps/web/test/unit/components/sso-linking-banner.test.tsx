// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

globalThis.React = React;

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

// Mock the provider-paths module
vi.mock("@/lib/sso/provider-paths", () => ({
  providerLabel: (provider: string) => {
    const labels: Record<string, string> = {
      GOOGLE_OIDC: "Google",
      MICROSOFT_OIDC: "Microsoft",
    };
    return labels[provider] ?? provider;
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
});

describe("SsoLinkingBanner", () => {
  it("renders when ssoEnabled and no linked identity", async () => {
    const { SsoLinkingBanner } = await import(
      "@/components/dashboard/sso-linking-banner"
    );

    render(
      <SsoLinkingBanner
        ssoEnabled={true}
        enforceSSO={false}
        hasLinkedIdentity={false}
        configs={[{ id: "sso_1", provider: "GOOGLE_OIDC" }]}
      />,
    );

    expect(
      screen.getByText(/organization has enabled SSO/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /link.*google/i })).toHaveAttribute(
      "href",
      "/api/user/sso/link?ssoConfigId=sso_1",
    );
  });

  it("does not render when user already has linked identity", async () => {
    const { SsoLinkingBanner } = await import(
      "@/components/dashboard/sso-linking-banner"
    );

    const { container } = render(
      <SsoLinkingBanner
        ssoEnabled={true}
        enforceSSO={false}
        hasLinkedIdentity={true}
        configs={[{ id: "sso_1", provider: "GOOGLE_OIDC" }]}
      />,
    );

    expect(container.firstChild).toBeNull();
  });

  it("does not render when SSO is not enabled", async () => {
    const { SsoLinkingBanner } = await import(
      "@/components/dashboard/sso-linking-banner"
    );

    const { container } = render(
      <SsoLinkingBanner
        ssoEnabled={false}
        enforceSSO={false}
        hasLinkedIdentity={false}
        configs={[]}
      />,
    );

    expect(container.firstChild).toBeNull();
  });

  it("can be dismissed and hides the banner", async () => {
    const { SsoLinkingBanner } = await import(
      "@/components/dashboard/sso-linking-banner"
    );

    render(
      <SsoLinkingBanner
        ssoEnabled={true}
        enforceSSO={false}
        hasLinkedIdentity={false}
        configs={[{ id: "sso_1", provider: "GOOGLE_OIDC" }]}
      />,
    );

    const dismissButton = screen.getByRole("button", { name: /dismiss/i });
    fireEvent.click(dismissButton);

    expect(
      screen.queryByText(/organization has enabled SSO/i),
    ).not.toBeInTheDocument();
  });

  it("cannot be dismissed when enforceSSO is true", async () => {
    const { SsoLinkingBanner } = await import(
      "@/components/dashboard/sso-linking-banner"
    );

    render(
      <SsoLinkingBanner
        ssoEnabled={true}
        enforceSSO={true}
        hasLinkedIdentity={false}
        configs={[{ id: "sso_1", provider: "GOOGLE_OIDC" }]}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /dismiss/i }),
    ).not.toBeInTheDocument();
  });
});
