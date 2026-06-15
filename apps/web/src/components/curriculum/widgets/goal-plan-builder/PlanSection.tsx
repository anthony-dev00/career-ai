"use client";

import { PlanSectionEditor } from "./PlanSectionEditor";
import type {
  GoalPlanSection,
  GoalPlanTeacherComment,
} from "@thorneai/types/curriculum";

interface PlanSectionProps {
  section: GoalPlanSection;
  onSectionChange: (sectionId: string, value: unknown) => void;
  teacherComment?: GoalPlanTeacherComment | null;
}

export function PlanSection({
  section,
  onSectionChange,
  teacherComment,
}: PlanSectionProps) {
  const labelId = `goal-plan-section-label-${section.id}`;
  const editorId = `goal-plan-section-editor-${section.id}`;

  return (
    <div className="space-y-2">
      <p id={labelId} className="text-sm font-medium text-foreground">
        {section.label}
      </p>
      <div id={editorId} role="group" aria-labelledby={labelId}>
        <PlanSectionEditor
          type={section.type}
          value={section.value}
          onChange={(value) => onSectionChange(section.id, value)}
        />
      </div>
      {teacherComment ? (
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Teacher feedback
          </p>
          <p className="mt-1 text-sm text-foreground">{teacherComment.comment}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            {teacherComment.teacherName} ·{" "}
            {new Date(teacherComment.updatedAt).toLocaleDateString()}
          </p>
        </div>
      ) : null}
    </div>
  );
}
