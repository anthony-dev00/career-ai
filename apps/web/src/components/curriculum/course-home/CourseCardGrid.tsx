"use client";

import type { MyClassSummary } from "@/lib/curriculum/types";

import { CourseCard } from "./CourseCard";

interface CourseCardGridProps {
  classes: MyClassSummary[];
  isStudent: boolean;
  canManage: boolean;
}

export function CourseCardGrid({
  classes,
  isStudent,
  canManage,
}: CourseCardGridProps) {
  return (
    <div
      role="list"
      aria-label="Classes"
      className="grid grid-cols-1 gap-3"
      data-tour="curriculum-cards"
    >
      {classes.map((cls) => (
        <div key={cls.classId} role="listitem">
          <CourseCard cls={cls} isStudent={isStudent} canManage={canManage} />
        </div>
      ))}
    </div>
  );
}
