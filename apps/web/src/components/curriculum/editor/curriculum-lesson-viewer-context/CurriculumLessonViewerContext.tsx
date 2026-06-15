"use client";

import * as React from "react";
import type { CurriculumLessonViewerContextValue } from "@/lib/curriculum/types";

export const CurriculumLessonViewerContext = React.createContext<
  CurriculumLessonViewerContextValue | null
>(null);
