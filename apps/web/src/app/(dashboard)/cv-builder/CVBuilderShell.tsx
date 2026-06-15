"use client";

import type { PropsWithChildren } from "react";
import { Flex, View } from "@instructure/ui";

// Register the Resume Builder module tour steps in the client bundle (THO-308).
// Side-effect import — must run on the client so the registry sees the steps
// before <ModuleTourWrapper moduleId="cv-builder" /> tries to read them.
import "@/lib/tour/modules/cv-builder-steps";

import { CVBuilderHero } from "./CVBuilderHero";
import { CVBuilderTabs } from "./CVBuilderTabs";
import { CVInstUIProvider } from "@/components/cv/CVInstUIProvider";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";
import { StartTutorialButton } from "@/components/tour/StartTutorialButton";
import type { CVBuilderSetupHeroSummary } from "@/lib/cv/setup-hero-types";

/**
 * Client shell for the Resume Builder section. Mirrors the chrome used by
 * the Career Simulation module so /cv-builder reads as part of the same
 * AI-tool family — the page itself (e.g. the workspace, the history list)
 * owns its own white card. The `data-tour` selectors on the header and
 * canvas are read by `lib/tour/modules/cv-builder-steps.ts`.
 *
 * Migrated to @instructure/ui (THO-354) — the outer surface uses the InstUI
 * `View` so background + spacing stays in the design system.
 */
export function CVBuilderShell({
  children,
  heroSummary,
}: PropsWithChildren<{ heroSummary: CVBuilderSetupHeroSummary }>) {
  return (
    <CVInstUIProvider>
      <View as="div" background="secondary" minHeight="100vh">
        <View as="div" display="block" padding="medium small">
          <Flex direction="column" gap="medium">
            <Flex.Item>
              <div data-tour="cv-builder-header">
                <CVBuilderHero summary={heroSummary} />
              </div>
            </Flex.Item>

            <Flex.Item>
              <CVBuilderTabs />
            </Flex.Item>

            <Flex.Item shouldGrow>
              <div className="flex-1" data-tour="cv-builder-canvas">
                <Flex direction="row" justifyItems="end" margin="0 0 small 0">
                  <StartTutorialButton moduleId="cv-builder" />
                </Flex>
                {children}
              </div>
            </Flex.Item>
          </Flex>
        </View>
        <ModuleTourWrapper moduleId="cv-builder" enabled={true} />
      </View>
    </CVInstUIProvider>
  );
}
