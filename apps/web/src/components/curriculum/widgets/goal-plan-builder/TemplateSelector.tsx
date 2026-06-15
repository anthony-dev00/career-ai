"use client";

import * as React from "react";
import { Button, View } from "@instructure/ui";
import type { GoalPlan } from "@thorneai/types/curriculum";
import type { GoalPlanTemplate } from "@/lib/curriculum/types";
import { instantiatePlan } from "@/lib/curriculum/plan-templates";
import { TemplateIcon } from "./TemplateIcon";

export { instantiatePlan };

interface TemplateSelectorProps {
  templates: GoalPlanTemplate[];
  onSelect: (plan: GoalPlan) => void;
}

export function TemplateSelector({ templates, onSelect }: TemplateSelectorProps) {
  const gridRef = React.useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = React.useState(false);

  React.useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const check = () => setAtBottom(el.scrollTop + el.clientHeight >= el.scrollHeight - 4);
    check();
    el.addEventListener("scroll", check, { passive: true });
    return () => el.removeEventListener("scroll", check);
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Choose a template</h2>
        <p className="text-sm text-muted-foreground">
          Select a planning template to get started with structured goal setting.
        </p>
      </div>
      <div className="relative">
      <div ref={gridRef} className="grid gap-4 sm:grid-cols-2 max-h-[480px] overflow-y-auto pr-1 pb-12">
        {templates.map((template) => (
          <View
            key={template.templateType}
            as="div"
            background="primary"
            borderWidth="small"
            borderColor="primary"
            borderRadius="medium"
            shadow="resting"
            padding="medium"
          >
            <div className="pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                  <TemplateIcon name={template.icon} className="h-4 w-4 text-primary" />
                </div>
                <h3 className="text-base font-semibold">{template.label}</h3>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{template.description}</p>
            </div>
            <div>
              <p className="mb-3 text-xs text-muted-foreground">
                {template.defaultSections.length} sections
                {template.defaultMilestones
                  ? ` · ${template.defaultMilestones.length} milestones`
                  : ""}
              </p>
              <Button size="small" color="primary" onClick={() => onSelect(instantiatePlan(template))}>
                Use this template
              </Button>
            </div>
          </View>
        ))}
      </div>
      {/* Gradient fade signals hidden templates — hidden when scrolled to the bottom */}
      {!atBottom && (
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-card to-transparent" />
      )}
      </div>
    </div>
  );
}
