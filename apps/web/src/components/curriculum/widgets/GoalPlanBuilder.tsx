"use client";

import { LessonWorkspaceLocalProvider } from "@/components/providers/lesson-workspace-local-provider";
import { LessonWorkspaceProvider } from "@/components/providers/lesson-workspace-provider";
import { useOptionalLessonWorkspace } from "@/components/providers/useOptionalLessonWorkspace";
import { GoalPlanBuilderInner } from "./goal-plan-builder/GoalPlanBuilderInner";
import type { GoalPlanBuilderProps } from "./goal-plan-builder/types";

export function GoalPlanBuilder({
  classId,
  lessonId,
  templateType,
  localWorkspaceOnly = false,
}: GoalPlanBuilderProps) {
  const parentWorkspace = useOptionalLessonWorkspace();
  const inner = (
    <GoalPlanBuilderInner
      classId={classId}
      lessonId={lessonId}
      templateType={templateType}
    />
  );

  if (localWorkspaceOnly) {
    return (
      <LessonWorkspaceLocalProvider classId={classId} lessonId={lessonId}>
        {inner}
      </LessonWorkspaceLocalProvider>
    );
  }

  if (parentWorkspace !== undefined) {
    return inner;
  }

  return (
    <LessonWorkspaceProvider
      key={`${classId}:${lessonId}:${templateType ?? ""}`}
      classId={classId}
      lessonId={lessonId}
    >
      {inner}
    </LessonWorkspaceProvider>
  );
}
