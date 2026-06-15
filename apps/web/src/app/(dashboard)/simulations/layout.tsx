"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

import { ModuleSetupShell } from "@/components/ai-modules/ModuleSetupShell";
import { SimulationsTabs } from "@/components/simulation/layout/SimulationsTabs";

const LIST_ROUTES = new Set(["", "new", "overview", "history"]);

function isDetailRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  const match = pathname.match(/^\/simulations\/([^/]*)/);
  if (!match) return false;
  const segment = match[1] ?? "";
  return !LIST_ROUTES.has(segment);
}

export default function SimulationsLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (isDetailRoute(pathname)) {
    return <>{children}</>;
  }
  return (
    <ModuleSetupShell
      title="Work Simulation"
      description="Practice real-world workplace scenarios with AI-powered guidance."
      tabs={<SimulationsTabs />}
    >
      {children}
    </ModuleSetupShell>
  );
}
