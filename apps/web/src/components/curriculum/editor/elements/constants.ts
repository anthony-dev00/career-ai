import {
  BookOpen,
  CheckCircle2,
  Timer,
  Target,
  Search,
  Calculator,
  Users,
  FileText,
  Mic,
  MessageSquare,
  Briefcase,
  Rocket,
} from "lucide-react";

export const WIDGET_ICONS: Record<string, typeof BookOpen> = {
  journal: BookOpen,
  assessment: CheckCircle2,
  timer: Timer,
  "goal-plan": Target,
  "career-search": Search,
  "financial-calc": Calculator,
  "peer-review": Users,
};

export const WIDGET_LABELS: Record<string, string> = {
  journal: "Student Journal",
  assessment: "Self-Assessment",
  timer: "Timer",
  "goal-plan": "Goal & Plan Builder",
  "career-search": "Career Explorer",
  "financial-calc": "Financial Calculator",
  "peer-review": "Peer Review",
};

export const LIVE_WIDGET_TYPES = new Set([
  "journal",
  "assessment",
  "timer",
  "goal-plan",
  "career-search",
  "financial-calc",
  "peer-review",
]);

export const TOOL_ICONS: Record<string, typeof Rocket> = {
  CV_ANALYSIS: FileText,
  CV_BUILDER: FileText,
  SPEECH_COACH: Mic,
  AI_INTERVIEW: MessageSquare,
  WORK_SIMULATION: Briefcase,
};

export const TOOL_NAMES: Record<string, string> = {
  CV_ANALYSIS: "CV Analyzer",
  CV_BUILDER: "CV Builder",
  SPEECH_COACH: "Speech Coach",
  AI_INTERVIEW: "AI Interview Coach",
  WORK_SIMULATION: "Work Simulation",
};
