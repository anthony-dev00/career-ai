export type InterviewRoleType = "user" | "ai" | "system";

export type InterviewTranscriptMessage = {
  id: string;
  sessionId: string;
  role: InterviewRoleType;
  text: string;
  offsetMs?: number | null;
  turn?: number | null;
  createdAt: string;
};

export type InterviewSessionPayload = {
  id: string;
  agentId?: string | null;
  conversationId?: string | null;
  status: "created" | "active" | "completed" | "errored";
  startedAt?: string | null;
  endedAt?: string | null;
  createdAt?: string;
};

export type InterviewServerMessage =
  | {
      type: "session.ready";
      session: InterviewSessionPayload;
      transcripts: InterviewTranscriptMessage[];
      connectionCount: number;
    }
  | { type: "session.updated"; session: InterviewSessionPayload }
  | { type: "session.ended" }
  | { type: "status"; status: string }
  | { type: "transcript"; transcript: InterviewTranscriptMessage };

export type InterviewClientMessage =
  | {
      type: "session.init";
      conversationId?: string | null;
      agentId?: string | null;
    }
  | {
      type: "transcript";
      role: InterviewRoleType;
      text: string;
      offsetMs?: number;
      turn?: number;
    }
  | { type: "status"; status: string }
  | { type: "event"; event: unknown }
  | { type: "end" };

export type InterviewDynamicVariables = {
  cluster?: string | null;
  job_role?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  industry?: string | null;
  question_focus?: string | null;
  target_role?: string | null;
  from_lesson?: boolean | null;
};

export type InterviewMetadata = Record<string, unknown> & {
  dynamicVariables?: InterviewDynamicVariables;
};
