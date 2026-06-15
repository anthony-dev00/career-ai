"use client";

import * as React from "react";
import type { CurriculumLessonViewerContextValue } from "@/lib/curriculum/types";
import { CurriculumLessonViewerContext } from "./CurriculumLessonViewerContext";

export function CurriculumLessonViewerProvider({
  value,
  children,
}: {
  value: CurriculumLessonViewerContextValue;
  children: React.ReactNode;
}) {
  return (
    <CurriculumLessonViewerContext.Provider value={value}>
      {children}
    </CurriculumLessonViewerContext.Provider>
  );
}
