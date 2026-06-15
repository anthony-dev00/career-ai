// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

globalThis.React = React;

import { PlatformGuideRenderer } from "@/components/org-admin/sso/PlatformGuide";
import { findGuide, PLATFORM_GUIDES } from "@/lib/sso/platform-guides";

const sp = {
  acsUrl: "https://auth.example.com/api/auth/sso/saml2/sp/acs/cfg_test",
  entityId: "https://auth.example.com/api/auth/sso/saml2/sp/metadata/cfg_test",
  spMetadataUrl: "https://auth.example.com/api/auth/sso/saml2/sp/metadata/cfg_test",
  redirectUri: "https://auth.example.com/api/auth/sso/callback/cfg_test",
  postLogoutRedirectUri: "https://app.example.com/auth/signin",
};

describe("PlatformGuideRenderer", () => {
  it("renders the Okta SAML guide title and step count", () => {
    const guide = findGuide("okta-saml");
    expect(guide).toBeDefined();
    if (!guide) return;

    render(<PlatformGuideRenderer guide={guide} sp={sp} />);

    expect(screen.getByText(guide.shortName)).toBeInTheDocument();
    // Each step renders the step's title text.
    for (const step of guide.steps) {
      expect(screen.getByText(step.title)).toBeInTheDocument();
    }
  });

  it("interpolates ACS_URL and ENTITY_ID into SAML guides", () => {
    const guide = findGuide("okta-saml");
    if (!guide) return;
    render(<PlatformGuideRenderer guide={guide} sp={sp} />);

    // entityId and spMetadataUrl resolve to the same template in our SP
    // values, so the URL appears more than once — that's expected.
    expect(screen.getByText(sp.acsUrl)).toBeInTheDocument();
    expect(screen.getAllByText(sp.entityId).length).toBeGreaterThan(0);
  });

  it("interpolates REDIRECT_URI into OIDC guides", () => {
    const guide = findGuide("okta-oidc");
    if (!guide) return;
    render(<PlatformGuideRenderer guide={guide} sp={sp} />);

    expect(screen.getByText(sp.redirectUri)).toBeInTheDocument();
  });

  it("renders without crashing for every platform guide", () => {
    for (const guide of PLATFORM_GUIDES) {
      const { unmount } = render(
        <PlatformGuideRenderer guide={guide} sp={sp} />,
      );
      expect(screen.getAllByText(guide.shortName).length).toBeGreaterThan(0);
      unmount();
    }
  });
});
