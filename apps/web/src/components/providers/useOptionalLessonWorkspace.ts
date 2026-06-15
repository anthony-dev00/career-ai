"use client";

import * as React from "react";
import { LessonWorkspaceContext } from "./lesson-workspace-provider";

export function useOptionalLessonWorkspace() {
  return React.useContext(LessonWorkspaceContext);
}
