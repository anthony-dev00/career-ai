import type { ComponentType } from "react";
import { FileText, Mic, BriefcaseBusiness, Bot } from "lucide-react";
import type { CurriculumToolType } from "@/lib/curriculum/types";

export const TOOL_ICONS: Partial<
  Record<CurriculumToolType, ComponentType<{ className?: string }>>
> = {
  CV_ANALYSIS: FileText,
  CV_BUILDER: FileText,
  SPEECH_COACH: Mic,
  AI_INTERVIEW: Bot,
  WORK_SIMULATION: BriefcaseBusiness,
};
