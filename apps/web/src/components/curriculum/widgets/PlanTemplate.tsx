import type { GoalPlan } from "@thorneai/types/curriculum";
import { ReadOnlySection } from "@/components/curriculum/widgets/ReadOnlySection";

interface PlanTemplateProps {
  plan: GoalPlan;
}

/**
 * Read-only renderer for a GoalPlan populated from a template.
 * Used for previewing or displaying a plan without editing capability.
 */
export function PlanTemplate({ plan }: PlanTemplateProps) {
  const lastUpdatedAt = new Date(plan.lastUpdated);
  const lastUpdatedLabel = Number.isNaN(lastUpdatedAt.getTime())
    ? "—"
    : lastUpdatedAt.toLocaleDateString();

  return (
    <div className="rounded-xl border border-border bg-card text-card-foreground shadow-sm">
      {/* Header */}
      <div className="border-b border-border px-6 py-4">
        <h2 className="text-lg font-semibold text-foreground">{plan.title}</h2>
      </div>

      {/* Sections */}
      <div className="space-y-6 p-6">
        {plan.sections.map((section) => (
          <ReadOnlySection key={section.id} section={section} />
        ))}

        {/* Milestones */}
        {plan.milestones.length > 0 && (
          <div className="space-y-2 border-t border-border pt-6">
            <p className="text-sm font-medium text-foreground">Milestones</p>
            <ul className="space-y-2">
              {plan.milestones.map((milestone) => (
                <li
                  key={milestone.id}
                  className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm"
                >
                  <span
                    className={`h-4 w-4 shrink-0 rounded-full border-2 ${
                      milestone.completed
                        ? "border-emerald-500 bg-emerald-500"
                        : "border-muted-foreground/40"
                    }`}
                  />
                  <span
                    className={
                      milestone.completed
                        ? "line-through text-muted-foreground"
                        : "text-foreground"
                    }
                  >
                    {milestone.title}
                  </span>
                  {milestone.dueDate && (
                    <span className="ml-auto text-xs text-muted-foreground">
                      {milestone.dueDate}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-border px-6 py-3">
        <p className="text-xs text-muted-foreground">
          Last updated: {lastUpdatedLabel}
        </p>
      </div>
    </div>
  );
}
