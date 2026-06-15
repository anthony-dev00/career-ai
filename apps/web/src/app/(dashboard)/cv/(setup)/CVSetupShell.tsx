"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Flex, View } from "@instructure/ui";

import "@/lib/tour/modules/cv-steps";

import { cn } from "@/lib/utils";
import { CVInstUIProvider } from "@/components/cv/CVInstUIProvider";
import { StartTutorialButton } from "@/components/tour/StartTutorialButton";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";
import { CVBackgroundImage } from "./CVBackgroundImage";
import { CVSetupHero } from "./CVSetupHero";
import type { CVAnalysisSetupHeroSummary } from "@/lib/cv/setup-hero-types";

const CV_TABS = [
  { href: "/cv/new", label: "New Session", match: "/cv/new" },
  { href: "/cv/overview", label: "Overview", match: "/cv/overview" },
  { href: "/cv/history", label: "History", match: "/cv/history" },
];

function CVTabs() {
  const pathname = usePathname();
  const active =
    CV_TABS.find((tab) => pathname?.startsWith(tab.match))?.href ?? null;

  return (
    <View
      as="div"
      background="primary"
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      shadow="resting"
      padding="xx-small"
    >
      <nav aria-label="Resume sections" className="flex w-full">
        <div className="flex w-full gap-2">
          {CV_TABS.map((tab) => {
            const isActive = active !== null && active === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex-1 rounded-md px-4 py-2 text-center text-[13px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700",
                  isActive
                    ? "bg-blue-700 text-white shadow-sm"
                    : "text-neutral-500 hover:bg-neutral-50 hover:text-neutral-900",
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </View>
  );
}

export function CVSetupShell({
  children,
  heroSummary,
}: {
  children: ReactNode;
  heroSummary: CVAnalysisSetupHeroSummary;
}) {
  return (
    <CVInstUIProvider>
      <View
        as="div"
        background="secondary"
        position="relative"
        minHeight="100vh"
      >
        <CVBackgroundImage />
        <View as="div" display="block" padding="medium small" position="relative">
          <Flex direction="column" gap="medium">
            <Flex.Item>
              <CVSetupHero summary={heroSummary} />
            </Flex.Item>

            <Flex.Item>
              <CVTabs />
            </Flex.Item>

            <Flex.Item>
              <View
                as="div"
                background="primary"
                borderRadius="medium"
                borderWidth="small"
                borderColor="primary"
                padding="medium"
              >
                <Flex direction="row" justifyItems="end" margin="0 0 small 0">
                  <StartTutorialButton moduleId="cv" />
                </Flex>
                {children}
              </View>
            </Flex.Item>
          </Flex>
        </View>
        <ModuleTourWrapper moduleId="cv" enabled={true} />
      </View>
    </CVInstUIProvider>
  );
}
