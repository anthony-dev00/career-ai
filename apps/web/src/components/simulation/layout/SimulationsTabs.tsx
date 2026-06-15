"use client";

import { ModuleTabs } from "@/components/ai-modules/ModuleTabs";

export function SimulationsTabs() {
  return (
    <ModuleTabs
      ariaLabel="Simulation sections"
      tabs={[
        { href: "/simulations/new", label: "New Simulation", match: "/simulations/new" },
        { href: "/simulations/overview", label: "Overview", match: "/simulations/overview" },
        { href: "/simulations/history", label: "History", match: "/simulations/history" },
      ]}
    />
  );
}
