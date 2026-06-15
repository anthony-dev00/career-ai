"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  getActiveSection,
  getClassIdFromPathname,
  getSecondaryNav,
  isStaffNavActive,
  STAFF_MANAGE_BASE,
} from "./staff-nav";

export interface SecondarySidebarProps {
  role: "ORG_ADMIN" | "TEACHER";
  /** Section label shown as the panel heading. */
  sectionLabel: string;
}

export function SecondarySidebar({ role, sectionLabel }: SecondarySidebarProps) {
  const pathname = usePathname() ?? "";
  const searchParams = useSearchParams();
  const section = getActiveSection(pathname);
  const classId = getClassIdFromPathname(pathname);
  const items = getSecondaryNav(section, role, classId);

  if (!items || items.length === 0) return null;

  const currentTab = searchParams?.get("tab") ?? null;

  return (
    <aside
      aria-label="Section navigation"
      className="hidden w-56 shrink-0 flex-col border-r border-border bg-background lg:flex"
    >
      <div className="px-4 py-4">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          {sectionLabel}
        </p>
      </div>

      <nav className="flex flex-1 flex-col gap-0.5 px-2 pb-4">
        {items.map((item) => {
          const [itemPath, itemQuery] = item.href.split("?");
          const itemTab = itemQuery
            ? new URLSearchParams(itemQuery).get("tab")
            : null;

          const normalized =
            pathname.endsWith("/") && pathname.length > 1 ? pathname.slice(0, -1) : pathname;

          const active = itemTab
            ? normalized === (itemPath ?? "") && currentTab === itemTab
            : item.exact
              ? normalized === (itemPath ?? "") && !currentTab
              : isStaffNavActive(pathname, item.href) && !currentTab;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-accent font-semibold text-foreground"
                  : "font-medium text-foreground/70 hover:bg-accent hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Classes section: back link to class list when inside a class */}
      {section === "classes" && classId && (
        <div className="border-t border-border px-2 py-3">
          <Link
            href={`${STAFF_MANAGE_BASE}/classes`}
            className="flex items-center gap-1.5 rounded-md px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            ← All classes
          </Link>
        </div>
      )}
    </aside>
  );
}
