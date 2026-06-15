"use client";

import * as React from "react";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import {
  BotMessageSquare,
  BriefcaseBusiness,
  Building2,
  FileSearch,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  Wrench,
  HelpCircle,
  Route,
  ScrollText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { OrganizationSwitcher } from "@/components/organizations/OrganizationSwitcher";
import { NotificationBell } from "@/components/dashboard/notification-bell";

import { signOut } from "@/lib/auth/client";

type SidebarItem = {
  id: string;
  label: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  href?: string;
  comingSoon?: boolean;
  exact?: boolean;
};

type SidebarSection = {
  id: string;
  title: string;
  items: SidebarItem[];
};

const sidebarSections: SidebarSection[] = [
  {
    id: "dashboard",
    title: "Dashboard",
    items: [
      {
        id: "overview",
        label: "Overview",
        icon: LayoutDashboard,
        href: "/dashboard",
      },
    ],
  },
  {
    id: "training-center",
    title: "Training Center",
    items: [
      {
        id: "ai-interview",
        label: "Mock Interview",
        icon: BotMessageSquare,
        href: "/interview",
      },
      {
        id: "speech-coach",
        label: "Speech Coach",
        icon: Mic,
        href: "/speech/coach",
      },
      {
        id: "work-simulation",
        label: "Career Simulation",
        icon: BriefcaseBusiness,
        href: "/simulations",
      },
      {
        id: "cv-analysis",
        label: "Resume Builder",
        icon: FileSearch,
        href: "/cv",
      },
      {
        id: "employment-services",
        label: "Employment Services",
        icon: Building2,
        href: "/employment-services",
      },
    ],
  },
  {
    id: "access-curriculum",
    title: "Access Curriculum",
    items: [
      {
        id: "learning-pathway",
        label: "Learning Pathway",
        icon: Route,
        href: "/curriculum",
      },
    ],
  },
  {
    id: "improve-productivity",
    title: "Improve Productivity",
    items: [
      {
        id: "success-tools",
        label: "Success Tools",
        icon: Wrench,
        comingSoon: true,
      },
    ],
  },
  {
    id: "need-help",
    title: "Need Help",
    items: [
      {
        id: "support-center",
        label: "Support Center",
        icon: HelpCircle,
        comingSoon: true,
      },
    ],
  },
  // Staff-only sections below
  {
    id: "manage",
    title: "Manage",
    items: [
      {
        id: "manage-overview",
        label: "Manage",
        icon: Settings2,
        href: "/curriculum/manage",
        exact: false,
      },
    ],
  },
  // Org-admin only: organization-wide audit feed
  {
    id: "organization",
    title: "Organization",
    items: [
      {
        id: "organization-audit",
        label: "Audit Logs",
        icon: ScrollText,
        href: "/organization/audit",
        exact: false,
      },
      {
        id: "organization-sso",
        label: "SSO",
        icon: KeyRound,
        href: "/organization/sso",
        exact: false,
      },
    ],
  },
];

const sidebarCollapseRoutePatterns: RegExp[] = [
  // CV session detail pages — exclude setup routes: /cv/new, /cv/overview, /cv/history, /cv/templates
  /^\/cv\/(?!new(?:\/|$)|overview(?:\/|$)|history(?:\/|$)|templates(?:\/|$))[^/]+(?:\/|$)/,
  // CV results and builder sub-pages (collapse regardless of session ID prefix)
  /^\/cv(?:\/.*)?\/results(?:\/|$)/,
  /^\/cv(?:\/.*)?\/builder(?:\/|$)/,
  // Speech session detail pages — exclude setup routes: /speech/coach, /speech/overview, /speech/history
  /^\/speech\/(?!coach(?:\/|$)|overview(?:\/|$)|history(?:\/|$))[^/]+(?:\/|$)/,
  // Speech results sub-pages
  /^\/speech(?:\/.*)?\/results(?:\/|$)/,
  // Interview session detail pages — exclude setup routes: /interview/new, /interview/overview, /interview/history
  /^\/interview\/(?!new(?:\/|$)|overview(?:\/|$)|history(?:\/|$))[^/]+(?:\/|$)/,
  // Simulation and interview session-level sub-pages (/:id/:sub-page)
  /^\/simulations\/[^/]+\/[^/]+(?:\/|$)/,
  /^\/interview\/[^/]+\/[^/]+(?:\/|$)/,
  // Curriculum lesson/quiz/test pages
  /^\/curriculum\/classes\/[^/]+\/lessons\/[^/]+(?:\/|$)/,
  /^\/curriculum\/classes\/[^/]+\/quizzes\/[^/]+(?:\/|$)/,
  /^\/curriculum\/classes\/[^/]+\/tests\/[^/]+(?:\/|$)/,
];

/** Thorne Points badge icons for the bottom section */
const MODULE_BADGES = [
  {
    key: "cv",
    label: "Resume",
    icon: FileSearch,
    gradient: "from-[#22c55e] to-[#15803d]",
    border: "border-[#22c55e]",
  },
  {
    key: "speech",
    label: "Speech",
    icon: Mic,
    gradient: "from-[#ef4444] to-[#991b1b]",
    border: "border-[#ef4444]",
  },
  {
    key: "simulation",
    label: "Sim",
    icon: BriefcaseBusiness,
    gradient: "from-[#fbbf24] to-[#92400e]",
    border: "border-[#b08516]",
  },
  {
    key: "interview",
    label: "AI",
    icon: BotMessageSquare,
    gradient: "from-[#3b82f6] to-[#1e3a8a]",
    border: "border-[#3b82f6]",
  },
];

/**
 * Render the shared sidebar UI used by both desktop and mobile dashboards.
 *
 * Matches the Figma design with a dark blue gradient background,
 * reorganized navigation sections, decorative stars, and
 * Thorne Points badge collection at the bottom.
 */

function SidebarContent({
  isCollapsed,
  onNavClick,
  initialRole,
}: {
  isCollapsed: boolean;
  onNavClick?: () => void;
  initialRole?: "ORG_ADMIN" | "TEACHER" | "STUDENT";
}) {
  const pathname = usePathname();
  const [isSigningOut, setIsSigningOut] = React.useState(false);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    await signOut({ callbackUrl: "/" });
    setIsSigningOut(false);
  };

  // Role is provided server-side via initialRole — no client fetch needed
  const membershipRole = initialRole ?? "STUDENT";

  // TEACHER / ORG_ADMIN see Dashboard + Manage + Organization; STUDENT sees everything except Manage/Organization
  // The "organization" section is ORG_ADMIN-only.
  const STAFF_SECTIONS = new Set([
    "dashboard",
    "manage",
    "organization",
  ]);
  const isStaff =
    membershipRole === "ORG_ADMIN" || membershipRole === "TEACHER";
  const isOrgAdmin = membershipRole === "ORG_ADMIN";

  // Hide staff-only sections for students
  const STUDENT_HIDDEN = new Set(["manage", "organization"]);
  // ORG_ADMIN-only sections (other staff don't see them)
  const ORG_ADMIN_ONLY = new Set(["organization"]);

  // "Most specific match wins" — prevents /curriculum from highlighting on /curriculum/manage/*
  const bestMatchHref = React.useMemo(() => {
    const candidates = sidebarSections
      .flatMap((s) => s.items)
      .filter((item) => {
        if (!item.href) return false;
        if (item.exact) return pathname === item.href;
        return (
          pathname === item.href ||
          (pathname?.startsWith(`${item.href}/`) ?? false)
        );
      })
      .map((item) => item.href!);
    // Longest href = most specific match
    return candidates.sort((a, b) => b.length - a.length)[0] ?? null;
  }, [pathname]);

  return (
    <div className="flex h-full flex-col bg-linear-to-b from-[#2563eb] to-[#1e3a8a]">
      {/* ───────── Header ───────── */}
      <div className={cn("border-b border-white/10 px-4 py-5", isCollapsed && "px-3")}>
        <div
          className={cn(
            "flex items-center",
            isCollapsed ? "justify-center" : "gap-3",
          )}
        >
          <div className="relative h-10 w-10 min-w-10 shrink-0">
            <Image
              src="/images/logo.png"
              alt="MyThorneAI logo"
              fill
              sizes="40px"
              className="rounded-full object-contain"
              priority
            />
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-white">
                MyThorneAI
              </h2>
              <p className="text-xs text-white/50">Dashboard</p>
            </div>
          )}
        </div>
        {isCollapsed ? (
          <div className="mt-3 flex justify-center text-white">
            <NotificationBell />
          </div>
        ) : null}
        {!isCollapsed && (
          <div className="mt-4 flex items-center gap-2">
            <div className="flex-1">
              <OrganizationSwitcher />
            </div>
          </div>
        )}
      </div>

      {/* ───────── Navigation ───────── */}
      <nav className="flex-1 overflow-y-auto px-4 py-4">
        {sidebarSections.map((section) => {
          // Staff (TEACHER/ORG_ADMIN) only see whitelisted sections
          if (isStaff && !STAFF_SECTIONS.has(section.id)) {
            return null;
          }
          // Students never see the Manage/Settings sections
          if (!isStaff && STUDENT_HIDDEN.has(section.id)) {
            return null;
          }
          // ORG_ADMIN-only sections hidden from TEACHER
          if (ORG_ADMIN_ONLY.has(section.id) && !isOrgAdmin) {
            return null;
          }
          return (
            <div key={section.id} className={cn("mb-5 last:mb-0 relative")}>
              {!isCollapsed && (
                <div className="relative mb-3 flex items-center gap-2 px-2">
                  <h3 className="text-sm font-normal text-white/50">
                    {section.title}
                  </h3>
                </div>
              )}

              <div className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.href
                    ? item.exact
                      ? pathname === item.href
                      : item.href === bestMatchHref
                    : false;

                  if (item.comingSoon) {
                    return (
                      <Button
                        key={item.id}
                        variant="ghost"
                        disabled={true}
                        aria-label={isCollapsed ? `${item.label} (coming soon)` : undefined}
                        className={cn(
                          "text-left transition-all duration-200 cursor-not-allowed text-white/30",
                          isCollapsed
                            ? "mx-auto h-11 w-11 justify-center rounded-full px-0"
                            : "w-full min-h-11 justify-start px-5 py-3",
                        )}
                      >
                        <Icon
                          className={cn(
                            "shrink-0",
                            isCollapsed
                              ? "h-4 w-4"
                              : "h-5 w-5 mr-2",
                          )}
                        />
                        {!isCollapsed && (
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-normal">
                              {item.label}
                            </span>
                          </span>
                        )}
                      </Button>
                    );
                  }

                  return (
                    <div key={item.id} className="relative">
                      <Link
                        href={item.href || "#"}
                        aria-label={isCollapsed ? item.label : undefined}
                        onClick={onNavClick}
                      >
                        <div
                          className={cn(
                            "flex h-12 items-center gap-2 rounded-lg px-5 py-3 text-sm font-medium transition-all duration-200",
                            isCollapsed && "mx-auto h-11 w-11 justify-center px-0 rounded-full",
                            isActive
                              ? "text-[#284bad]"
                              : "text-white/50 hover:text-white/80 hover:bg-white/5",
                          )}
                          style={isActive ? { backgroundImage: "linear-gradient(160.57deg, #fff5e9 44.7%, #fed490 160.07%)" } : undefined}
                        >
                          <Icon
                            className={cn(
                              "shrink-0",
                              isCollapsed ? "h-4 w-4" : "h-5 w-5",
                            )}
                          />
                          {!isCollapsed && (
                            <span className="truncate">
                              {item.label}
                            </span>
                          )}
                        </div>
                      </Link>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* ───────── Thorne Points Badges (students only) ───────── */}
      {!isStaff && !isCollapsed && (
        <div className="mx-4 mb-3 overflow-hidden rounded-lg bg-linear-to-b from-[#2563eb] to-[#1e3a8a] shadow-[0px_4px_40px_0px_rgba(78,113,232,0.15)]">
          {/* Heading */}
          <div className="relative flex items-center gap-2 px-4 pt-4 pb-2">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
              <path d="M13 2L3 14H12L11 22L21 10H12L13 2Z" fill="#f59e0b" stroke="#d97706" strokeWidth="1"/>
            </svg>
            <span className="text-lg font-bold text-white/50">Thorne Points</span>
            {/* Decorative dots */}
            <svg className="absolute right-12 top-3 h-3 w-3 text-white/10" viewBox="0 0 8 8"><circle cx="4" cy="4" r="4" fill="currentColor"/></svg>
          </div>
          {/* Badge row */}
          <div className="flex items-center justify-center gap-2.5 px-4 pb-4">
            {MODULE_BADGES.map((badge) => {
              const BadgeIcon = badge.icon;
              return (
                <div
                  key={badge.key}
                  className="relative flex flex-col items-center"
                  role="img"
                  aria-label={`${badge.label} Thorne Points badge`}
                >
                  <div className={cn(
                    "relative flex h-11.25 w-11.25 items-center justify-center rounded-full border",
                    badge.border,
                  )}>
                    <div className={cn("absolute inset-0 rounded-full bg-linear-to-b", badge.gradient)} />
                    <BadgeIcon className="relative h-4 w-4 text-white" aria-hidden="true" />
                    <div className="absolute inset-0 rounded-full shadow-[inset_0px_2px_2px_0px_rgba(0,0,0,0.25)]" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ───────── Bottom Actions ───────── */}
      <div className="border-t border-white/10 p-4 space-y-3">
        {/* Sign out */}
        <Button
          variant="ghost"
          onClick={handleSignOut}
          disabled={isSigningOut}
          aria-label={isCollapsed ? (isSigningOut ? "Signing out" : "Sign out") : undefined}
          className={cn(
            "w-full justify-start text-left transition-all duration-200 border border-red-400/30 bg-red-500/10 text-red-300 hover:border-red-400/50 hover:bg-red-500/20 hover:text-red-200",
            isCollapsed ? "px-2 justify-center" : "px-3",
          )}
        >
          <LogOut
            className={cn(
              "shrink-0",
              isCollapsed ? "h-4 w-4" : "h-4 w-4 mr-3",
            )}
          />
          {!isCollapsed && (
            <span className="font-medium">
              {isSigningOut ? "Signing out..." : "Sign out"}
            </span>
          )}
        </Button>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────
   Main DashboardSidebar component
   Desktop: inline sidebar with collapse toggle
   Mobile/Tablet (<lg): Sheet drawer
   ────────────────────────────────────────────────────────── */

interface DashboardSidebarProps {
  mobileOpen?: boolean;
  onMobileOpenChange?: (open: boolean) => void;
  initialRole?: "ORG_ADMIN" | "TEACHER" | "STUDENT";
}

export function DashboardSidebar({
  mobileOpen = false,
  onMobileOpenChange,
  initialRole,
}: DashboardSidebarProps) {
  const pathname = usePathname();
  const currentPath = pathname ?? "";
  const isStaff = initialRole === "ORG_ADMIN" || initialRole === "TEACHER";
  const isForcedCollapse = sidebarCollapseRoutePatterns.some((pattern) =>
    pattern.test(currentPath),
  );
  const shouldAutoCollapse = isForcedCollapse || isStaff;
  const [isCollapsed, setIsCollapsed] = useState(shouldAutoCollapse);

  useEffect(() => {
    setIsCollapsed(shouldAutoCollapse);
  }, [shouldAutoCollapse]);

  useEffect(() => {
    const width = isCollapsed ? "5rem" : "17rem";
    document.documentElement.style.setProperty(
      "--dashboard-sidebar-width",
      width,
    );
    return () => {
      document.documentElement.style.removeProperty(
        "--dashboard-sidebar-width",
      );
    };
  }, [isCollapsed]);

  // Close mobile drawer on navigation
  useEffect(() => {
    if (mobileOpen) {
      onMobileOpenChange?.(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <>
      {/* ───── Desktop sidebar (lg and above) ───── */}
      <div
        data-tour="sidebar"
        className={cn(
          "relative z-40 hidden h-screen transition-all duration-300 ease-in-out lg:block",
          isCollapsed ? "w-20" : "w-68",
        )}
      >
        {/* Toggle Button */}
        <button
          type="button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "absolute -right-4 top-7 z-50 flex items-center justify-center",
            "h-8 w-8 rounded-full",
            "border border-neutral-200 bg-white shadow-md",
            "text-neutral-500 transition-all",
            "hover:bg-[#eef2ff] hover:text-[#335DD3] hover:border-[#c9cff8] hover:shadow-lg",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#335DD3]/40 focus-visible:ring-offset-2",
          )}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        <SidebarContent isCollapsed={isCollapsed} initialRole={initialRole} />
      </div>

      {/* ───── Mobile/Tablet drawer (below lg) ───── */}
      <Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
        <SheetContent
          side="left"
          className="w-70 p-0 sm:max-w-70 [&>button]:hidden"
        >
          <SheetTitle className="sr-only">Navigation menu</SheetTitle>
          <SidebarContent
            isCollapsed={false}
            onNavClick={() => onMobileOpenChange?.(false)}
            initialRole={initialRole}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
