// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { vi } from "vitest";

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

import { SsoOverview } from "@/components/admin/sso/SsoOverview";

const baseConfig = {
  id: "sso_1",
  provider: "GOOGLE_OIDC" as const,
  enabled: true,
  breakGlassActiveUntil: null,
  domainLinks: [],
  scimConfig: null,
  _count: { roleMappings: 0, certificates: 1 },
};

describe("SsoOverview cert expiry banner", () => {
  it("does not render banner when no certificates are expiring", () => {
    const config = {
      ...baseConfig,
      certificates: [
        {
          id: "cert_1",
          expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
          isPrimary: true,
        },
      ],
    };

    render(<SsoOverview organizationId="org_1" configs={[config]} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders amber warning when cert expires within 30 days", () => {
    const config = {
      ...baseConfig,
      certificates: [
        {
          id: "cert_1",
          expiresAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
          isPrimary: true,
        },
      ],
    };

    render(<SsoOverview organizationId="org_1" configs={[config]} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/Google primary certificate expires in/i);
    expect(alert.className).toContain("amber");
  });

  it("renders red banner when cert has already expired", () => {
    const config = {
      ...baseConfig,
      certificates: [
        {
          id: "cert_1",
          expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
          isPrimary: true,
        },
      ],
    };

    render(<SsoOverview organizationId="org_1" configs={[config]} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/has expired/i);
    expect(alert.className).toContain("red");
  });

  it("chooses the soonest-expiring certificate across configs", () => {
    const configA = {
      ...baseConfig,
      id: "sso_a",
      provider: "MICROSOFT_OIDC" as const,
      certificates: [
        {
          id: "cert_a",
          expiresAt: new Date(Date.now() + 25 * 24 * 60 * 60 * 1000),
          isPrimary: true,
        },
      ],
    };
    const configB = {
      ...baseConfig,
      id: "sso_b",
      provider: "GOOGLE_OIDC" as const,
      certificates: [
        {
          id: "cert_b",
          expiresAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
          isPrimary: false,
        },
      ],
    };

    render(
      <SsoOverview organizationId="org_1" configs={[configA, configB]} />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/Google/);
  });
});
