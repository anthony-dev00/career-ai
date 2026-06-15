export type PortfolioItemType =
  | "JOURNAL_ENTRY"
  | "CAREER_PLAN"
  | "CV_DRAFT"
  | "SPEECH_RECORDING"
  | "INTERVIEW_TRANSCRIPT"
  | "SIMULATION_DEBRIEF"
  | "SELF_ASSESSMENT"
  | "CUSTOM";

export type PortfolioShareScope = "private" | "class_only" | "public";

export interface PortfolioItem {
  id: string;
  studentId: string;
  itemType: PortfolioItemType;
  title: string;
  description: string | null;
  // Polymorphic source refs
  lessonId: string | null;
  cvSessionId: string | null;
  speechSessionId: string | null;
  interviewSessionId: string | null;
  simulationRunId: string | null;
  content: PortfolioItemContent | null;
  featured: boolean;
  createdAt: Date;
  updatedAt: Date;
  // Derived display fields (populated by queries)
  sourceScore?: number | null;
  previewSnippet?: string | null;
}

export interface PortfolioItemContent {
  // Shared across item types
  snippet?: string;
  score?: number;
  // CV
  overallScore?: number;
  progressStage?: string;
  // Speech
  speechScore?: number;
  speechDuration?: number;
  // Journal / self-assessment
  journalText?: string;
  // Career plan / goal
  goalSummary?: string;
  // Share settings — stored per-item but authoritative on the portfolio level
  shareScope?: PortfolioShareScope;
  // Reorder position — stored as content since no order column exists
  sortOrder?: number;
  [key: string]: unknown;
}

export interface PortfolioSettings {
  shareScope: PortfolioShareScope;
  publicToken: string | null;
}

export interface StudentPortfolio {
  items: PortfolioItem[];
  settings: PortfolioSettings;
  studentName: string | null;
  studentEmail: string;
}

// ─── Suggestion types ─────────────────────────────────────

export interface PortfolioSuggestion {
  itemType: PortfolioItemType;
  title: string;
  description: string;
  sourceId: string;
  sourceScore?: number | null;
  previewSnippet?: string | null;
  alreadyAdded: boolean;
  // Polymorphic source refs — only one will be set
  cvSessionId?: string;
  speechSessionId?: string;
  lessonId?: string;
}
