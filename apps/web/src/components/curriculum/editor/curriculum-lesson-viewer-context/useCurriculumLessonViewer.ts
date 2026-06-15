"use client";

import * as React from "react";
import { CurriculumLessonViewerContext } from "./CurriculumLessonViewerContext";

export function useCurriculumLessonViewer() {
  return React.useContext(CurriculumLessonViewerContext);
}
