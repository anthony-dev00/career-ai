import { JAMIL_ASSISTANT } from "@/components/tool-setup-hero/jamil-assistant";
import { ToolSetupHero } from "@/components/tool-setup-hero/ToolSetupHero";
import type { CVAnalysisSetupHeroSummary } from "@/lib/cv/setup-hero-types";

export function CVSetupHero({
  summary,
}: {
  summary: CVAnalysisSetupHeroSummary;
}) {
  return (
    <ToolSetupHero
      assistant={{ ...JAMIL_ASSISTANT, label: "Your resume coach" }}
      description="Upload your resume and get AI feedback on ATS compatibility, skill gaps, and career fit."
      eyebrow="Resume Analyzer - AI Feedback"
      metrics={summary.metrics}
      title="Analyze your resume before you submit it."
    />
  );
}
