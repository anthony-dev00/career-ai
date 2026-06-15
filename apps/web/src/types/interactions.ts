import { z } from "zod";

import {
  InteractionSceneObjectiveSchema,
  InteractionSceneRubricItemSchema,
  InteractionSceneVoiceSchema,
} from "@/types/simulations/tasks";

export const InteractionLimitsSchema = z.object({
  maxTurns: z.number().int().positive(),
  maxDurationSec: z.number().int().positive(),
});

export type InteractionSceneObjective = z.infer<
  typeof InteractionSceneObjectiveSchema
>;

export type InteractionSceneRubricItem = z.infer<
  typeof InteractionSceneRubricItemSchema
>;

export type InteractionSceneVoice = z.infer<typeof InteractionSceneVoiceSchema>;

export type InteractionEventType =
  | "session_started"
  | "user_transcript"
  | "agent_response"
  | "agent_state"
  | "user_state"
  | "checkpoint_update"
  | "hint"
  | "budget_warning"
  | "session_complete"
  | "session_cancelled";

export interface InteractionSessionDescriptor {
  sessionId: string;
  sceneId: string;
  userId: string;
  status: "pending" | "active" | "completed" | "cancelled" | "timeout";
  limits: {
    maxTurns: number;
    maxDurationSec: number;
  };
  startedAt: string;
  transport?: "livekit_room";
}

export interface SessionStartedEvent {
  type: "session_started";
  session: InteractionSessionDescriptor;
  objectives: InteractionSceneObjective[];
}

export interface UserTranscriptEvent {
  type: "user_transcript";
  turnId?: string;
  text: string;
  confidence: number | null;
  turnSequence: number;
  timestamp: number;
  isFinal?: boolean;
  objectiveId?: string;
  audioUrl?: string;
}

export interface AgentResponseEvent {
  type: "agent_response";
  turnId?: string;
  text: string;
  voiceId?: string;
  audioUrl?: string;
  latencyMs?: number;
  turnSequence: number;
  timestamp: number;
}

export interface CheckpointUpdateEvent {
  type: "checkpoint_update";
  objectiveId: string;
  status: "pending" | "in_progress" | "completed";
  turnSequence: number;
}

export interface HintEvent {
  type: "hint";
  text: string;
  turnSequence: number;
  items?: string[];
  focusObjectiveId?: string | null;
  stage?: "agent" | "user";
}

export interface BudgetWarningEvent {
  type: "budget_warning";
  remainingTurns: number;
  remainingSeconds: number;
}

export interface SessionCompleteEvent {
  type: "session_complete";
  summary: string;
  completionReason: string;
  score?: number;
  rubric: Array<{
    rubricId: string;
    key: string;
    score: number;
    rationale?: string;
  }>;
}

export interface SessionCancelledEvent {
  type: "session_cancelled";
  reason: string;
}

export interface AgentStateEvent {
  type: "agent_state";
  state: "initializing" | "idle" | "listening" | "thinking" | "speaking";
  turnSequence: number;
  timestamp: number;
}

export interface UserStateEvent {
  type: "user_state";
  state: "listening" | "speaking";
  timestamp: number;
}

export type InteractionStreamEvent =
  | SessionStartedEvent
  | UserTranscriptEvent
  | AgentResponseEvent
  | CheckpointUpdateEvent
  | HintEvent
  | BudgetWarningEvent
  | SessionCompleteEvent
  | SessionCancelledEvent
  | AgentStateEvent
  | UserStateEvent;
