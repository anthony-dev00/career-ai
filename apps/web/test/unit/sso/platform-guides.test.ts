import { describe, it, expect } from "vitest";

import {
  PLATFORM_GUIDES,
  findGuide,
} from "@/lib/sso/platform-guides";

describe("PLATFORM_GUIDES registry", () => {
  it("includes every required platform/protocol combo", () => {
    const expected = [
      "okta-saml",
      "okta-oidc",
      "azure-saml",
      "azure-oidc",
      "google-saml",
      "google-oidc",
      "jumpcloud-saml",
      "jumpcloud-oidc",
      "auth0-saml",
      "auth0-oidc",
    ];
    const slugs = PLATFORM_GUIDES.map((g) => g.slug);
    for (const slug of expected) {
      expect(slugs).toContain(slug);
    }
  });

  it("each guide has unique slug, ≥5 steps, and at least one SP value", () => {
    const seen = new Set<string>();
    for (const guide of PLATFORM_GUIDES) {
      expect(seen.has(guide.slug)).toBe(false);
      seen.add(guide.slug);
      expect(guide.steps.length).toBeGreaterThanOrEqual(5);
      expect(guide.spValues.length).toBeGreaterThanOrEqual(1);
      expect(guide.platform.length).toBeGreaterThan(0);
      expect(guide.shortName.length).toBeGreaterThan(0);
      // Protocol must be one of the two valid values.
      expect(["SAML", "OIDC"]).toContain(guide.protocol);
    }
  });

  it("findGuide returns the guide for a known slug", () => {
    const okta = findGuide("okta-saml");
    expect(okta).toBeDefined();
    expect(okta?.protocol).toBe("SAML");
  });

  it("findGuide returns undefined for unknown slug", () => {
    expect(findGuide("not-a-real-platform")).toBeUndefined();
  });
});
