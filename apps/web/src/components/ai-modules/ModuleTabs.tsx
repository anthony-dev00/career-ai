"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Flex, Text, View } from "@instructure/ui";

import { cn } from "@/lib/utils";

export type ModuleTabsItem = {
  href: string;
  label: string;
  /** Path prefix that, when matched against the current pathname, marks the tab active. */
  match: string;
  /** Match strategy. Defaults to `prefix` (pathname?.startsWith(match)).
   *  Use `exact` when two tabs share a prefix (`/cv/overview` vs `/cv/overview/x`). */
  matchStrategy?: "exact" | "prefix";
};

/**
 * Shared top-tabs primitive used by every AI module setup layout (CV, Speech,
 * Interview, Simulations). Renders Next/Link anchors styled to match the
 * Canvas/InstUI top-nav idiom: an underline under the active item, semi-muted
 * inactive labels, no rounded backgrounds.
 *
 * Note: we use Link anchors (not InstUI Tabs) because tab switching here drives
 * SSR route changes, not in-page panel state. The visual treatment matches the
 * existing top-nav pattern used across the codebase.
 */
export function ModuleTabs({
  ariaLabel,
  tabs,
}: {
  ariaLabel: string;
  tabs: ModuleTabsItem[];
}) {
  const pathname = usePathname();
  const active = tabs.find((tab) => {
    if (!pathname) return false;
    if (tab.matchStrategy === "exact") return pathname === tab.match;
    return pathname.startsWith(tab.match);
  })?.href ?? null;

  return (
    <View
      as="nav"
      aria-label={ariaLabel}
      borderWidth="0 0 small 0"
      borderColor="primary"
    >
      <Flex gap="large" wrap="wrap">
        {tabs.map((tab) => {
          const isActive = active === tab.href;
          return (
            <Flex.Item key={tab.href}>
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative -mb-px inline-block px-1 pb-3 pt-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056D2]",
                  isActive
                    ? "after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#0056D2]"
                    : "",
                )}
              >
                <Text
                  weight="weightImportant"
                  color={isActive ? "primary" : "secondary"}
                >
                  {tab.label}
                </Text>
              </Link>
            </Flex.Item>
          );
        })}
      </Flex>
    </View>
  );
}
