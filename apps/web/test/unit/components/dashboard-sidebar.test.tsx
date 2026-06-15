// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";

globalThis.React = React;

const usePathnameMock = vi.fn(() => "/dashboard");

vi.mock("next/navigation", () => ({
  usePathname: () => usePathnameMock(),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next/image", () => ({
  default: ({
    alt,
    src,
  }: React.ImgHTMLAttributes<HTMLImageElement> & { src: string }) => (
    <span aria-label={alt} data-next-image={src} />
  ),
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    ...props
  }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button {...props}>{children}</button>
  ),
}));

vi.mock("@/components/ui/sheet", () => ({
  Sheet: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetTitle: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/organizations/OrganizationSwitcher", () => ({
  OrganizationSwitcher: () => <div>Organization Switcher</div>,
}));

vi.mock("@/components/dashboard/notification-bell", () => ({
  NotificationBell: () => <div>Notification Bell</div>,
}));

vi.mock("@/lib/auth/client", () => ({
  signOut: vi.fn(),
}));

describe("DashboardSidebar", () => {
  beforeEach(() => {
    usePathnameMock.mockReturnValue("/dashboard");
  });

  it("renders Employment Services navigation for students", () => {
    render(<DashboardSidebar initialRole="STUDENT" />);

    expect(
      screen.getAllByRole("link", { name: "Employment Services" }).length,
    ).toBeGreaterThan(0);
  });

  it("does not render employment service submenu links", () => {
    render(<DashboardSidebar initialRole="STUDENT" />);

    expect(screen.queryByRole("link", { name: "Job Placement" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Interview Coaching" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Resume Support" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Speech Coaching" })).not.toBeInTheDocument();
  });
});
