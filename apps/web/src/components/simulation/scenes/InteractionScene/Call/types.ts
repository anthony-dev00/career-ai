import type { InteractionSceneVoice, SessionCompleteEvent } from "@/types/interactions";

export interface ConversationMessage {
  id: string;
  turnId?: string;
  speaker: "agent" | "user";
  text: string;
  turnSequence: number;
  timestamp: number;
  audioUrl?: string;
  voiceId?: string;
  isLive?: boolean;
}

export interface ObjectiveState {
  status: "pending" | "in_progress" | "completed";
  label: string;
}

export type ObjectiveProgress = Record<string, ObjectiveState>;

export interface InteractionCallCompletion {
  summary: string;
  completionReason: string;
  score?: number;
  rubric: SessionCompleteEvent["rubric"];
  turnsTaken: number;
  durationSec: number;
  transcript: ConversationMessage[];
  objectives: ObjectiveProgress;
}

export type InteractionLimits = {
  maxTurns: number;
  maxDurationSec: number;
};

export interface Persona {
  name: string;
  role?: string;
  style?: string;
  voice?: InteractionSceneVoice;
}
