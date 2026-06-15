"use client";

import type { GoalPlanSection } from "@thorneai/types/curriculum";
import { ReadOnlyText } from "./ReadOnlyText";
import { ReadOnlyList } from "./ReadOnlyList";
import { ReadOnlyTimeline } from "./ReadOnlyTimeline";
import { ReadOnlyChecklist } from "./ReadOnlyChecklist";

interface ReadOnlySectionProps {
  section: GoalPlanSection;
}

export function ReadOnlySection({ section }: ReadOnlySectionProps) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-foreground">{section.label}</p>
      <div className="rounded-lg border border-border bg-card p-3">
        {section.type === "text" && <ReadOnlyText value={section.value} />}
        {section.type === "list" && <ReadOnlyList value={section.value} />}
        {section.type === "timeline" && (
          <ReadOnlyTimeline value={section.value} />
        )}
        {section.type === "checklist" && (
          <ReadOnlyChecklist value={section.value} />
        )}
      </div>
    </div>
  );
}
