"use client";

import type { PropsWithChildren } from "react";
import { usePathname } from "next/navigation";

// Register the Speech Coach module tour steps in the client bundle
import "@/lib/tour/modules/speech-steps";

import { SpeechBackgroundImage } from "./SpeechBackgroundImage";
import { SpeechSetupHero } from "./SpeechSetupHero";
import { SpeechTabs } from "@/components/speech/SpeechTabs";
import { SpeechInstUIProvider } from "@/components/speech/SpeechInstUIProvider";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";
import { StartTutorialButton } from "@/components/tour/StartTutorialButton";
import type { SpeechSetupHeroSummary } from "@/lib/speech/setup-hero-types";

const SPEECH_SETUP_PATHS = new Set([
  "/speech/coach",
  "/speech/overview",
  "/speech/history",
]);

export function SpeechSetupShell({
  children,
  heroSummary,
}: PropsWithChildren<{ heroSummary: SpeechSetupHeroSummary }>) {
  const pathname = usePathname();

  if (!SPEECH_SETUP_PATHS.has(pathname)) {
    return <>{children}</>;
  }

  return (
    <div className="relative min-h-screen bg-(--dashboard-surface)">
      <SpeechBackgroundImage />
      <div className="relative px-4 pb-8 pt-6 md:px-6 md:pb-12 md:pt-8">
        <div className="pointer-events-none absolute -top-130 left-1/2 hidden h-205 w-205 -translate-x-1/2 rounded-full bg-blue-100 opacity-80 blur-3xl md:block" />

        <div className="relative z-10 space-y-6">
          <div data-tour="speech-header">
            <SpeechSetupHero summary={heroSummary} />
          </div>

          <SpeechTabs />

          <SpeechInstUIProvider>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-6">
              <div className="mb-4 flex justify-end">
                <StartTutorialButton moduleId="speech" />
              </div>
              {children}
            </div>
          </SpeechInstUIProvider>
        </div>
      </div>
      <ModuleTourWrapper moduleId="speech" enabled={true} />
    </div>
  );
}
