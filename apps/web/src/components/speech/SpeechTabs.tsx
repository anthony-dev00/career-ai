"use client";

import { ModuleTabs } from "@/components/ai-modules/ModuleTabs";

export function SpeechTabs() {
  return (
    <ModuleTabs
      ariaLabel="Speech sections"
      tabs={[
        { href: "/speech/coach", label: "New Session", match: "/speech/coach" },
        { href: "/speech/overview", label: "Overview", match: "/speech/overview" },
        { href: "/speech/history", label: "History", match: "/speech/history" },
      ]}
    />
  );
}
