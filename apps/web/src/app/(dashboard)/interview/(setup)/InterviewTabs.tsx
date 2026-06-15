"use client";

import { ModuleTabs } from "@/components/ai-modules/ModuleTabs";

export function InterviewTabs() {
  return (
    <ModuleTabs
      ariaLabel="Interview sections"
      tabs={[
        { href: "/interview/new", label: "New Session", match: "/interview/new", matchStrategy: "exact" },
        { href: "/interview/overview", label: "Overview", match: "/interview/overview", matchStrategy: "exact" },
        { href: "/interview/history", label: "History", match: "/interview/history", matchStrategy: "exact" },
      ]}
    />
  );
}
