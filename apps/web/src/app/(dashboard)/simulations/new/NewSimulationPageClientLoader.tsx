"use client";

import dynamic from "next/dynamic";
import type { ReadyMadeTemplateSummary } from "./NewSimulationPageClient";

const NewSimulationPageClient = dynamic(
  () => import("./NewSimulationPageClient"),
  { ssr: false },
);

export function NewSimulationPageClientLoader({
  initialTemplates,
  initialError,
}: {
  initialTemplates: ReadyMadeTemplateSummary[];
  initialError?: string | null;
}) {
  // PageTourWrapper is mounted once at the student layout level
  // (StudentLayoutShell) and gated by `dashboardTourActive`. Don't mount it
  // again here — the layout-level instance handles this route.
  return (
    <NewSimulationPageClient
      initialTemplates={initialTemplates}
      initialError={initialError}
    />
  );
}
