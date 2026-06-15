export type SceneScoreStatus = "pending" | "running" | "completed" | "failed";

export interface ScoreMetricDetail {
  key: string;
  label: string;
  value?: number;
  unit?: string;
  target?: string;
  status?: "good" | "warn" | "risk";
  description?: string;
  displayValue?: string;
}

export interface ScoreDimension {
  key: string;
  label: string;
  score: number;
  grade?: string;
  rationale?: string | null;
  metrics?: ScoreMetricDetail[];
}

export interface CoachIssue {
  dimension?: string;
  what_happened?: string;
  when?: string;
  why_it_matters?: string;
  how_to_fix?: string;
  drill?: string;
  severity?: string;
}

export interface CoachScoreItem {
  name: string;
  score: number;
  rationale?: string | null;
}

export interface CoachReport {
  summary: string;
  scorecard: CoachScoreItem[];
  issues: CoachIssue[];
  top_moments?: Array<{ start: number; end: number; note: string }>;
  rewrites?: Array<{ start: number; end: number; original: string; improved: string }>;
  drills?: string[];
  targets?: Record<string, unknown>;
}

export type InteractionAudioTurnStatus = "pending" | "processing" | "completed" | "failed";

export interface InteractionAudioTurnScore {
  id: string;
  turnId: string | null;
  sequence: number | null;
  transcript: string | null;
  audioKey: string | null;
  audioUrl?: string | null;
  status: InteractionAudioTurnStatus;
  overallScore?: number | null;
  summary?: string | null;
  scorecard?: ScoreDimension[];
  report?: CoachReport | null;
  turnScore?: {
    score: number;
    rationale: string;
    focusObjectives?: string[];
    suggestions?: string[];
  } | null;
  startedAt?: string | null;
  completedAt?: string | null;
  error?: string | null;
}

export interface InteractionAudioBreakdown {
  totalTurns: number;
  completedTurns: number;
  averageScore: number | null;
  turns: InteractionAudioTurnScore[];
}

export interface InteractionTranscriptBreakdown {
  status: "pending" | "running" | "completed" | "failed";
  overallScore: number | null;
  summary?: string | null;
  scorecard?: ScoreDimension[];
  issues?: CoachReport["issues"];
  highlights?: string[];
}

export interface InteractionScoreBreakdown {
  type: "interaction";
  summary?: string | null;
  scorecard?: ScoreDimension[] | null;
  report?: CoachReport | null;
  audio?: InteractionAudioBreakdown;
  transcript?: InteractionTranscriptBreakdown;
}

export type SceneScoreBreakdown = InteractionScoreBreakdown | Record<string, unknown>;

export interface SceneScoreSnapshot {
  sceneId: string;
  sceneType: "CHOICE" | "CLASSIFY" | "INTERACTION" | "DESCRIPTION";
  status: SceneScoreStatus;
  score?: number;
  maxScore?: number;
  breakdown?: SceneScoreBreakdown | null;
  error?: string | null;
  updatedAt: string;
  progress?: number;
  message?: string;
  taskId?: string;
  taskName?: string | null;
  taskDescription?: string | null;
  sceneTitle?: string | null;
}

export type SceneScoreEvent = {
  type: "scene-update";
  sessionId: string;
  scene: SceneScoreSnapshot;
  overallScore?: number | null;
};

export type InteractionTurnScoreStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed";

export interface InteractionTurnScoreSnapshot {
  id: string;
  sceneId: string;
  userId: string;
  conversationId: string;
  turnId: string;
  sequence: number;
  status: InteractionTurnScoreStatus;
  attempts: number;
  llmScore: number | null;
  audioScore: number | null;
  finalScore: number | null;
  rationale: string | null;
  focusObjectives: string[];
  suggestions: string[];
  objectiveContext: Record<string, unknown> | null;
  audioAnalysis: Record<string, unknown> | null;
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
}

export type InteractionTurnScoringStreamEvent =
  | {
      type: "snapshot";
      sceneId: string;
      sessionId: string;
      scene: SceneScoreSnapshot | null;
      turns: InteractionTurnScoreSnapshot[];
    }
  | {
      type: "turn-update";
      sceneId: string;
      sessionId: string;
      turn: InteractionTurnScoreSnapshot;
    }
  | {
      type: "scene-update";
      sceneId: string;
      sessionId: string;
      scene: SceneScoreSnapshot;
    };
