import { JAMIL_ASSISTANT } from "@/components/tool-setup-hero/jamil-assistant";
import { ToolSetupHero } from "@/components/tool-setup-hero/ToolSetupHero";
import type { InterviewSetupHeroSummary } from "@/lib/interview/setup-hero-types";

export function InterviewSetupHero({
  summary,
}: {
  summary: InterviewSetupHeroSummary;
}) {
  return (
    <ToolSetupHero
      assistant={{ ...JAMIL_ASSISTANT, label: "Your interviewer" }}
      description="Realistic mock interviews with AI-powered coaching. Get personalized feedback on what you said, how you said it, and how to improve."
      eyebrow="AI Interview - Mock Practice"
      metrics={summary.metrics}
      title="Practice with Jamil before the real thing."
    />
  );
}
