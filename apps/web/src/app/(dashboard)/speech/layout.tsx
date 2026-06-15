"use client";

import type { PropsWithChildren } from "react";
import { usePathname } from "next/navigation";

import { ModuleSetupShell } from "@/components/ai-modules/ModuleSetupShell";
import { SpeechTabs } from "@/components/speech/SpeechTabs";

const SETUP_ROUTES = new Set([
  "/speech",
  "/speech/coach",
  "/speech/overview",
  "/speech/history",
  "/speech/new",
]);

function isSetupRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return SETUP_ROUTES.has(pathname);
}

export default function SpeechLayout({ children }: PropsWithChildren) {
  const pathname = usePathname();
  if (!isSetupRoute(pathname)) {
    return <>{children}</>;
  }
  return (
    <ModuleSetupShell
      title="Speech Coach"
      description="Record a short take, get clear AI feedback on clarity, pacing, and confidence."
      tabs={<SpeechTabs />}
    >
      {children}
    </ModuleSetupShell>
  );
}
