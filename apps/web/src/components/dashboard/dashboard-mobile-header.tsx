"use client";

import Image from "next/image";
import { Menu } from "lucide-react";
import { Flex, IconButton, Text } from "@instructure/ui";
import { OrganizationSwitcher } from "@/components/organizations/OrganizationSwitcher";
import { NotificationBell } from "@/components/dashboard/notification-bell";

interface DashboardMobileHeaderProps {
  onOpenSidebar: () => void;
}

/**
 * Render the mobile-only dashboard header containing the navigation menu button,
 * logo, notification bell, and organization switcher.
 *
 * Uses Instructure UI primitives (Flex / IconButton / Text) for the inner
 * controls; the outer sticky <header> keeps Tailwind utilities for the
 * responsive `lg:hidden` behavior and sticky positioning that View props
 * don't cleanly cover.
 */
export function DashboardMobileHeader({
  onOpenSidebar,
}: DashboardMobileHeaderProps) {
  return (
    <header className="sticky top-0 z-50 flex h-14 items-center justify-between border-b border-neutral-200 bg-white px-4 lg:hidden">
      <Flex direction="row" alignItems="center" gap="small">
        <Flex.Item>
          <IconButton
            screenReaderLabel="Open navigation menu"
            withBackground={false}
            withBorder={false}
            onClick={onOpenSidebar}
          >
            <Menu size={20} aria-hidden />
          </IconButton>
        </Flex.Item>
        <Flex.Item>
          <Flex direction="row" alignItems="center" gap="x-small">
            <Flex.Item>
              <div className="relative h-8 w-8">
                <Image
                  src="/images/logo.png"
                  alt="MyThorneAI logo"
                  fill
                  sizes="32px"
                  className="rounded-full object-contain"
                  priority
                />
              </div>
            </Flex.Item>
            <Flex.Item>
              <Text size="medium" weight="bold">
                MyThorneAI
              </Text>
            </Flex.Item>
          </Flex>
        </Flex.Item>
      </Flex>
      <Flex direction="row" alignItems="center" gap="xx-small">
        <Flex.Item>
          <NotificationBell />
        </Flex.Item>
        <Flex.Item>
          <div className="max-w-[140px] sm:max-w-[180px]">
            <OrganizationSwitcher />
          </div>
        </Flex.Item>
      </Flex>
    </header>
  );
}
