"use client";

import type { ReactNode } from "react";

import { ModuleSetupShell } from "@/components/ai-modules/ModuleSetupShell";
import { ModuleTabs } from "@/components/ai-modules/ModuleTabs";

export default function CVLayout({ children }: { children: ReactNode }) {
  return (
    <ModuleSetupShell
      title="Resume Review"
      description="Upload your resume and get instant AI feedback. ATS compatibility, skill gaps, and career-fit insights so you stand out."
      tabs={
        <ModuleTabs
          ariaLabel="Resume sections"
          tabs={[
            { href: "/cv/new", label: "New Session", match: "/cv/new" },
            { href: "/cv/overview", label: "Overview", match: "/cv/overview" },
            { href: "/cv/history", label: "History", match: "/cv/history" },
            { href: "/cv/templates", label: "Templates", match: "/cv/templates" },
          ]}
        />
      }
    >
      {children}
    </ModuleSetupShell>
  );
}
