// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/dashboard/notification-bell", () => ({
  NotificationBell: () => null,
}));
import { render, screen } from "@testing-library/react";

globalThis.React = React;

import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";

describe("StaffPageHeader", () => {
  it("renders title, description, and breadcrumb links", () => {
    render(
      <StaffPageHeader
        breadcrumbs={[
          { href: "/curriculum/manage", label: "Manage" },
          { label: "Members" },
        ]}
        title="Members"
        description="Organization roster."
        primaryAction={<button type="button">Invite</button>}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Members" })).toBeInTheDocument();
    expect(screen.getByText("Organization roster.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Manage" })).toHaveAttribute(
      "href",
      "/curriculum/manage",
    );
    expect(screen.getByRole("button", { name: "Invite" })).toBeInTheDocument();
  });
});
