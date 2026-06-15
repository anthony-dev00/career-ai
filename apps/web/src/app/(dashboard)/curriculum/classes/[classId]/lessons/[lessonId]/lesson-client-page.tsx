"use client";

import { GoalPlanBuilder } from "@/components/curriculum/widgets/GoalPlanBuilder";

export function LessonClientPage({
  classId,
  lessonId,
}: {
  classId: string;
  lessonId: string;
}) {
  return (
    <div className="p-4 lg:p-8">
      <div className="mx-auto max-w-3xl">
        <GoalPlanBuilder classId={classId} lessonId={lessonId} />
      </div>
    </div>
  );
}
