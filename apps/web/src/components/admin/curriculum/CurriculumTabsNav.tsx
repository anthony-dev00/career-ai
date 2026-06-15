"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutList, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  {
    href: "/admin/curriculum",
    label: "All",
    icon: LayoutList,
    // "All" stays active across detail sub-views (docs, open redirect)
    // because those are drill-downs from the list, not a separate section.
    match: (pathname: string) =>
      pathname === "/admin/curriculum" ||
      pathname.startsWith("/admin/curriculum/docs") ||
      pathname.startsWith("/admin/curriculum/open"),
  },
  {
    href: "/admin/curriculum/generate",
    label: "Generate",
    icon: Sparkles,
    match: (pathname: string) =>
      pathname.startsWith("/admin/curriculum/generate"),
  },
] as const;

/**
 * Route-based tabs at the top of every /admin/curriculum/* page.
 * Replaces the previous in-page <Tabs> (client-only) so each tab is a
 * real, navigable, deep-linkable URL. Detail views like
 * /admin/curriculum/versions/[version] and
 * /admin/curriculum/docs/[docId]/* inherit the "All" tab as active —
 * they're sub-views of the list.
 */
export function CurriculumTabsNav() {
  const pathname = usePathname();
  return (
    <nav
      className="-mb-2 inline-flex items-center gap-1 rounded-md border border-border bg-card p-1 text-sm shadow-sm"
      aria-label="Curriculum sections"
    >
      {TABS.map(({ href, label, icon: Icon, match }) => {
        const isActive = match(pathname);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "inline-flex items-center gap-1.5 rounded px-3 py-1.5 transition-colors",
              isActive
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
            aria-current={isActive ? "page" : undefined}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
