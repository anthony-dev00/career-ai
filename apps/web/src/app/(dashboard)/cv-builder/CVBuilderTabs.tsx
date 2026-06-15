"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { View } from "@instructure/ui";

import { cn } from "@/lib/utils";

const CV_BUILDER_TABS = [
  { href: "/cv-builder/new", label: "New", match: "/cv-builder/new" },
  {
    href: "/cv-builder/history",
    label: "History",
    match: "/cv-builder/history",
  },
];

/**
 * Tabs for the Resume Builder shell. Restyled to the Instructure UI surface
 * pattern landed in THO-352/THO-354 (white card with `borderColor="primary"`
 * + `shadow="resting"`). Tabs themselves stay as <Link>s so Next routing
 * intercepts the click and we keep the existing aria-current contract
 * without pulling in InstUI's Tabs component (which is built for in-page
 * tab panels, not route-level navigation).
 */
export function CVBuilderTabs() {
  const pathname = usePathname();
  const active =
    CV_BUILDER_TABS.find((tab) => pathname?.startsWith(tab.match))?.href ??
    "/cv-builder/new";

  return (
    <View
      as="div"
      background="primary"
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      shadow="resting"
      padding="xx-small"
      data-tour="cv-builder-tabs"
    >
      <nav
        aria-label="Resume Builder sections"
        className="grid grid-cols-2 gap-2"
      >
        {CV_BUILDER_TABS.map((tab) => {
          const isActive = active === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "rounded-md px-4 py-3 text-center text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700",
                isActive
                  ? "bg-blue-700 text-white shadow-sm"
                  : "text-neutral-600 hover:text-neutral-900",
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </View>
  );
}
