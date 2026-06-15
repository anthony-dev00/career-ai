// @vitest-environment jsdom

import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  ensurePersonalWorkspace: vi.fn(),
  prisma: {
    user: { findUnique: vi.fn() },
    ssoConfig: { findMany: vi.fn() },
    organization: { findUnique: vi.fn() },
    organizationMember: { findUnique: vi.fn() },
    ssoIdentity: { findMany: vi.fn() },
    account: { findMany: vi.fn() },
  },
}));

vi.mock("next/font/google", () => ({
  Lato: () => ({ className: "lato", variable: "--lato", style: { fontFamily: "Lato" } }),
}));

vi.mock("@/lib/auth/server", () => ({
  getServerSession: () => mocks.getServerSession(),
}));

vi.mock("@/lib/server/organizations", () => ({
  ensurePersonalWorkspace: (args: unknown) =>
    mocks.ensurePersonalWorkspace(args),
}));

vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock("@/components/auth/SignOutRedirect", async () => {
  const React = await import("react");
  return {
    SignOutRedirect: (props: { callbackUrl: string }) =>
      React.createElement("div", {
        "data-testid": "sign-out",
        "data-callback-url": props.callbackUrl,
      }),
  };
});

vi.mock("@/components/providers/organizations-provider", async () => {
  const React = await import("react");
  return {
    OrganizationsProvider: (props: { children: React.ReactNode }) =>
      React.createElement(
        "div",
        { "data-testid": "org-provider" },
        props.children,
      ),
  };
});

vi.mock("@/components/student/StudentLayoutShell", async () => {
  const React = await import("react");
  return {
    StudentLayoutShell: (props: { children: React.ReactNode }) =>
      React.createElement(
        "section",
        { "data-testid": "student-layout" },
        props.children,
      ),
  };
});

vi.mock("@/components/dashboard/dashboard-layout-client", async () => {
  const React = await import("react");
  return {
    DashboardLayoutClient: (props: {
      children: React.ReactNode;
      ssoHasLinkedIdentity: boolean;
    }) =>
      React.createElement(
        "section",
        {
          "data-testid": "dashboard-layout",
          "data-has-linked-identity": String(props.ssoHasLinkedIdentity),
        },
        props.children,
      ),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("React", React);
});

describe("(dashboard) layout SSO enforcement gate", () => {
  it("treats an OIDC better-auth Account as a linked SSO identity", async () => {
    mocks.getServerSession.mockResolvedValue({
      user: { id: "user_1", name: "Admin", email: "admin@school.edu" },
    });
    mocks.prisma.user.findUnique
      .mockResolvedValueOnce({ id: "user_1" })
      .mockResolvedValueOnce({
        id: "user_1",
        activeOrganizationId: "org_1",
        status: "ACTIVE",
      });
    mocks.ensurePersonalWorkspace.mockResolvedValue("org_1");
    mocks.prisma.ssoConfig.findMany.mockResolvedValue([
      { id: "sso_google", provider: "GOOGLE_OIDC", enforceSSO: true },
    ]);
    mocks.prisma.organization.findUnique.mockResolvedValue({
      billingModel: "SEATS",
      tokenEndDate: null,
      timezone: "America/Chicago",
    });
    mocks.prisma.organizationMember.findUnique
      .mockResolvedValueOnce({ suspended: false })
      .mockResolvedValueOnce({ role: "ORG_ADMIN" });
    mocks.prisma.ssoIdentity.findMany.mockResolvedValue([]);
    mocks.prisma.account.findMany.mockResolvedValue([{ id: "acct_1" }]);

    const { default: DashboardLayout } =
      await import("@/app/(dashboard)/layout");
    const element = await DashboardLayout({
      children: <main>Dashboard content</main>,
    });
    render(element);

    expect(mocks.prisma.account.findMany).toHaveBeenCalledWith({
      where: {
        userId: "user_1",
        providerId: { in: ["sso_google"] },
      },
      select: { id: true },
    });
    expect(
      screen
        .getByTestId("dashboard-layout")
        .getAttribute("data-has-linked-identity"),
    ).toBe("true");
  });
});
