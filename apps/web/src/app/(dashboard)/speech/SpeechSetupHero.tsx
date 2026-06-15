import { JAMIL_ASSISTANT } from "@/components/tool-setup-hero/jamil-assistant";
import { ToolSetupHero } from "@/components/tool-setup-hero/ToolSetupHero";
import type { SpeechSetupHeroSummary } from "@/lib/speech/setup-hero-types";

export function SpeechSetupHero({
  summary,
}: {
  summary: SpeechSetupHeroSummary;
}) {
  return (
    <ToolSetupHero
      assistant={{ ...JAMIL_ASSISTANT, label: "Your speech coach" }}
      description="Practice speaking with AI feedback on pace, clarity, tone, and body language."
      eyebrow="Speech Coach - Practice Studio"
      metrics={summary.metrics}
      title="Rehearse with Jamil before you present."
    />
  );
}
