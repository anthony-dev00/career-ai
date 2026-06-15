"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { STAFF_MANAGE_BASE } from "./staff-nav";

interface ClassNavTabsProps {
  classId: string;
  role: "ORG_ADMIN" | "TEACHER";
}

type ClassTab = { label: string; href: string };

export function ClassNavTabs({ classId, role }: ClassNavTabsProps) {
  const pathname = usePathname() ?? "";
  const base = `${STAFF_MANAGE_BASE}/classes/${classId}`;

  const tabs: ClassTab[] = [
    { label: "Overview",  href: base },
    { label: "Students",  href: `${base}/students` },
    { label: "Plans",     href: `${base}/plans` },
    ...(role === "TEACHER" ? [{ label: "Journals", href: `${base}/journals` }] : []),
  ];

  function isActive(href: string) {
    if (href === base) {
      // exact match for overview — don't highlight when on /students, /plans etc.
      return pathname === base || pathname === `${base}/`;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="-mb-px flex gap-0 overflow-x-auto border-b border-border" role="tablist">
      {tabs.map((tab) => {
        const active = isActive(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            role="tab"
            aria-selected={active}
            className={cn(
              "shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
