import type { GoalPlanSection } from "@thorneai/types/curriculum";
import { SectionPlaceholder } from "@/components/curriculum/widgets/SectionPlaceholder";
import { SectionTypeIcon } from "@/components/curriculum/widgets/SectionTypeIcon";

export function ReadOnlySection({ section }: { section: GoalPlanSection }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <SectionTypeIcon type={section.type} />
        <p className="text-sm font-medium text-foreground">{section.label}</p>
      </div>
      <SectionPlaceholder section={section} />
    </div>
  );
}
