import type {
  InteractionSessionDescriptor,
  InteractionStreamEvent,
  InteractionSceneObjective,
  HintEvent,
} from "@/types/interactions";

export type InteractionWsErrorCode =
  | "unauthorized"
  | "forbidden"
  | "invalid_payload"
  | "session_expired"
  | "internal_error";

export interface InteractionWsClientEndSession {
  type: "session.end";
  reason?: string;
}

export interface InteractionWsClientPing {
  type: "ping";
  timestamp: number;
}

export type InteractionWsClientMessage =
  | InteractionWsClientEndSession
  | InteractionWsClientPing;

export interface InteractionWsServerReady {
  type: "session.ready";
  session: InteractionSessionDescriptor;
  objectives: InteractionSceneObjective[];
  /**
   * Connection identifier assigned by the server for presence tracking.
   */
  connectionId: string;
  /**
   * Current number of active connections for the session.
   */
  connectionCount: number;
  /**
   * Snapshot of the current conversation history.
   */
  history: InteractionWsHistoryMessage[];
  /**
   * Objective status map keyed by objective id/label.
   */
  objectiveState: Record<string, "pending" | "in_progress" | "completed">;
  /**
   * Number of turns already taken by the user.
   */
  turnsTaken: number;
  /**
   * Most recent saved hint for the active session, if any.
   */
  currentHint?: HintEvent | null;
  /**
   * Flag indicating whether this is a brand new session or an existing one.
   */
  isNew: boolean;
}

export interface InteractionWsServerAck {
  type: "ack";
  action: "session.end";
}

export interface InteractionWsServerPresence {
  type: "presence";
  event: "joined" | "left";
  connectionId: string;
  userId: string;
  /**
   * Updated total number of active connections.
   */
  connectionCount: number;
  /**
   * True when the event is related to the client's own connection.
   */
  self: boolean;
}

export interface InteractionWsServerStreamEvent {
  type: "event";
  event: InteractionStreamEvent;
}

export interface InteractionWsServerError {
  type: "error";
  code: InteractionWsErrorCode;
  message: string;
  turnId?: string;
}

export interface InteractionWsServerPong {
  type: "pong";
  timestamp: number;
}

export interface InteractionWsHistoryMessage {
  id: string;
  turnId?: string;
  speaker: "user" | "agent" | string;
  turnSequence: number;
  text: string;
  timestamp: number;
  audioUrl?: string;
  voiceId?: string;
}

export type InteractionWsServerMessage =
  | InteractionWsServerReady
  | InteractionWsServerAck
  | InteractionWsServerPresence
  | InteractionWsServerStreamEvent
  | InteractionWsServerError
  | InteractionWsServerPong;

export type InteractionWsMessage =
  | InteractionWsClientMessage
  | InteractionWsServerMessage;
