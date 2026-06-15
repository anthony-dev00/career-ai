// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

globalThis.React = React;

import { SsoProviderButton } from "@/components/auth/sso-provider-button";

describe("SsoProviderButton", () => {
  it("renders Google SSO button with correct label", () => {
    render(<SsoProviderButton provider="GOOGLE_OIDC" ssoConfigId="sso_1" />);
    expect(
      screen.getByRole("link", { name: /continue with google/i }),
    ).toBeInTheDocument();
  });

  it("renders Microsoft SSO button with correct label", () => {
    render(
      <SsoProviderButton provider="MICROSOFT_OIDC" ssoConfigId="sso_2" />,
    );
    expect(
      screen.getByRole("link", { name: /continue with microsoft/i }),
    ).toBeInTheDocument();
  });

  it("renders SAML SSO button with correct label", () => {
    render(
      <SsoProviderButton provider="GENERIC_SAML" ssoConfigId="sso_3" />,
    );
    expect(
      screen.getByRole("link", { name: /continue with saml/i }),
    ).toBeInTheDocument();
  });

  it("links to SSO redirect route with correct ssoConfigId", () => {
    render(
      <SsoProviderButton provider="GOOGLE_OIDC" ssoConfigId="cfg_abc" />,
    );
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute(
      "href",
      "/api/auth/sso/redirect?ssoConfigId=cfg_abc",
    );
  });

  it("includes custom callbackPath in href when provided", () => {
    render(
      <SsoProviderButton
        provider="GOOGLE_OIDC"
        ssoConfigId="cfg_abc"
        callbackPath="/dashboard?ssoLinked=true"
      />,
    );
    const link = screen.getByRole("link");
    const href = link.getAttribute("href")!;
    expect(href).toContain("callbackPath=");
    expect(href).toContain(
      encodeURIComponent("/dashboard?ssoLinked=true"),
    );
  });

  it("uses 'Accept' verb when variant is 'accept'", () => {
    render(
      <SsoProviderButton
        provider="GOOGLE_OIDC"
        ssoConfigId="sso_1"
        variant="accept"
      />,
    );
    expect(
      screen.getByRole("link", { name: /accept with google/i }),
    ).toBeInTheDocument();
  });
});
