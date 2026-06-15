"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NotificationBell } from "@/components/dashboard/notification-bell";
import { cn } from "@/lib/utils";

export type StaffBreadcrumb = { label: string; href?: string };

export interface StaffPageHeaderProps {
  /** Location trail; last item is usually current page (omit `href`). */
  breadcrumbs?: StaffBreadcrumb[];
  title: string;
  description?: string;
  /** Single primary action for the page (e.g. Save, Create, Invite). */
  primaryAction?: React.ReactNode;
  /** Outlined / ghost actions next to primary. */
  secondaryActions?: React.ReactNode;
  className?: string;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
}

/**
 * Page header zone for staff (teacher / org admin) surfaces: breadcrumbs, title,
 * and page-level actions — separate from global navigation and main content.
 */
export function StaffPageHeader({
  breadcrumbs,
  title,
  description,
  primaryAction,
  secondaryActions,
  className,
  searchQuery,
  onSearchChange,
}: StaffPageHeaderProps) {
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  return (
    <header className={cn("pb-4", className)}>
      {/* Top bar: breadcrumbs (left) + search + bell (right) */}
      <div className="flex items-center gap-4 border-b border-border pb-3 mb-4">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <nav aria-label="Breadcrumb" className="min-w-0">
            <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
              {breadcrumbs.map((bc, i) => (
                <li key={`${bc.label}-${i}`} className="flex items-center gap-1">
                  {i > 0 ? (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
                  ) : null}
                  {bc.href ? (
                    <Link
                      href={bc.href}
                      className="hover:text-foreground transition-colors"
                    >
                      {bc.label}
                    </Link>
                  ) : (
                    <span className="font-medium text-foreground">{bc.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        ) : null}

        {/* Search + bell */}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchRef}
              placeholder="Search..."
              value={searchQuery ?? ""}
              onChange={onSearchChange ? (e) => onSearchChange(e.target.value) : undefined}
              readOnly={!onSearchChange}
              className="h-9 w-44 pl-9 pr-14 text-sm"
            />
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-5 select-none items-center rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
              ⌘K
            </kbd>
          </div>
          <NotificationBell />
        </div>
      </div>

      {/* Title + actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {(primaryAction != null || secondaryActions != null) ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
            {secondaryActions}
            {primaryAction}
          </div>
        ) : null}
      </div>
    </header>
  );
}
