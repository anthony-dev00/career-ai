"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  ORG_ADMIN_NAV,
  TEACHER_NAV,
  getActiveSection,
  getClassIdFromPathname,
  getSecondaryNav,
  isStaffNavActive,
  STAFF_MANAGE_BASE,
} from "./staff-nav";
import { PrimaryStaffSidebar } from "./PrimaryStaffSidebar";
import { SecondarySidebar } from "./SecondarySidebar";
import type { TeacherClassSummary } from "@/lib/curriculum/types";

export interface StaffShellProps {
  role: "ORG_ADMIN" | "TEACHER";
  children: React.ReactNode;
  initialClasses?: TeacherClassSummary[];
}

const SECTION_LABELS: Record<string, string> = {
  members:       "Members",
  classes:       "Classes",
  reports:       "Reports",
  subscriptions: "Library",
  settings:      "Settings",
  journals:      "Journals",
  activity:      "Activity",
  overview:      "Overview",
};

export function StaffShell({ role, children, initialClasses }: StaffShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname() ?? "";
  const section = getActiveSection(pathname);
  const sectionLabel = SECTION_LABELS[section] ?? "Manage";

  const classId = getClassIdFromPathname(pathname);
  const secondaryItems = getSecondaryNav(section, role, classId);
  const hasSecondary = secondaryItems && secondaryItems.length > 0;

  // Mobile nav combines primary + secondary into one drawer
  const primaryItems = role === "ORG_ADMIN" ? ORG_ADMIN_NAV : TEACHER_NAV;

  return (
    <div className="flex min-h-screen">
      {/* ── Desktop: icon rail + context panel ─────────────────────── */}
      <PrimaryStaffSidebar role={role} initialClasses={initialClasses} />
      {hasSecondary && (
        <SecondarySidebar role={role} sectionLabel={sectionLabel} />
      )}

      {/* ── Main content ────────────────────────────────────────────── */}
      <div className="min-w-0 flex-1">
        {/* Mobile top bar */}
        <div className="flex items-center gap-3 border-b border-border bg-background px-4 py-3 lg:hidden">
          <Button
            variant="ghost"
            size="icon"
            sound="swoosh"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <span className="text-sm font-semibold text-foreground">
            {sectionLabel}
          </span>
        </div>

        {/* Page content */}
        <div className="px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </div>

      {/* ── Mobile drawer ────────────────────────────────────────────── */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 bg-slate-900 p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>

          <div className="px-4 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              Manage
            </p>
          </div>

          {/* Primary items */}
          <nav className="flex flex-col gap-0.5 px-2" aria-label="Main navigation">
            {primaryItems.map((item) => {
              const Icon = item.icon;
              const active = isStaffNavActive(pathname, item.href, item.exact);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-white/15 text-white"
                      : "text-slate-300 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Secondary items when present */}
          {hasSecondary && (
            <>
              <div className="mx-4 my-3 border-t border-slate-700" />
              <div className="px-4 pb-2">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                  {sectionLabel}
                </p>
              </div>
              <nav className="flex flex-col gap-0.5 px-2" aria-label="Section navigation">
                {secondaryItems.map((item) => {
                  const active = isStaffNavActive(pathname, item.href.split("?")[0] ?? "");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                        active
                          ? "bg-white/15 text-white"
                          : "text-slate-300 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      {item.label}
                    </Link>
                  );
                })}

                {section === "classes" && classId && (
                  <Link
                    href={`${STAFF_MANAGE_BASE}/classes`}
                    onClick={() => setMobileOpen(false)}
                    className="mt-1 rounded-md px-3 py-2 text-xs text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    ← All classes
                  </Link>
                )}
              </nav>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
