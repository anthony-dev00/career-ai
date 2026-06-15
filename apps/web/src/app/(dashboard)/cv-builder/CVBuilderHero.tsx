import { JAMIL_ASSISTANT } from "@/components/tool-setup-hero/jamil-assistant";
import { ToolSetupHero } from "@/components/tool-setup-hero/ToolSetupHero";
import type { CVBuilderSetupHeroSummary } from "@/lib/cv/setup-hero-types";

export function CVBuilderHero({
  summary,
}: {
  summary: CVBuilderSetupHeroSummary;
}) {
  return (
    <ToolSetupHero
      assistant={{ ...JAMIL_ASSISTANT, label: "Your resume coach" }}
      description="Build your resume from scratch, refine each section, and resume a past draft when you are ready."
      eyebrow="Resume Builder - Draft Studio"
      metrics={summary.metrics}
      title="Build a stronger resume with Jamil."
    />
  );
}
