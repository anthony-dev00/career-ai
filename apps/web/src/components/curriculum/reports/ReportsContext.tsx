"use client";

import { createContext, useContext } from "react";
import type { ReportClassOption, TeacherOption, CurriculumOption } from "./types";

export interface ReportsContextValue {
  classes: ReportClassOption[];
  isOrgAdmin: boolean;
  teachers: TeacherOption[];
  curricula: CurriculumOption[];
}

export const ReportsContext = createContext<ReportsContextValue>({
  classes: [],
  isOrgAdmin: false,
  teachers: [],
  curricula: [],
});

export function useReportsContext(): ReportsContextValue {
  return useContext(ReportsContext);
}
