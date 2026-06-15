import type { HintEvent } from "@/types/interactions";

import type { ConversationMessage } from "./types";
import { mergeConversationMessages } from "./utils";

export interface LiveCallUIState {
  messages: ConversationMessage[];
  hint: HintEvent | null;
  greetingLocked: boolean;
  greetingStarted: boolean;
  connectionLost: boolean;
  completed: boolean;
}

type LiveCallReadyAction = {
  type: "session.ready";
  messages: ConversationMessage[];
  isNew: boolean;
};

type LiveCallMessageAction = {
  type: "user_transcript" | "agent_response";
  message: ConversationMessage;
};

type LiveCallHintAction = {
  type: "hint";
  hint: HintEvent;
};

type LiveCallAgentStateAction = {
  type: "agent_state";
  state: "initializing" | "idle" | "listening" | "thinking" | "speaking";
  turnSequence: number;
};

type LiveCallAction =
  | LiveCallReadyAction
  | LiveCallMessageAction
  | LiveCallHintAction
  | LiveCallAgentStateAction
  | { type: "connection_lost" }
  | { type: "session_complete" };

export function createInitialLiveCallUIState(): LiveCallUIState {
  return {
    messages: [],
    hint: null,
    greetingLocked: false,
    greetingStarted: false,
    connectionLost: false,
    completed: false,
  };
}

export function reduceLiveCallUIState(
  state: LiveCallUIState,
  action: LiveCallAction,
): LiveCallUIState {
  switch (action.type) {
    case "session.ready":
      return {
        messages: action.messages,
        hint: null,
        greetingLocked: action.isNew && action.messages.length === 0,
        greetingStarted: false,
        connectionLost: false,
        completed: false,
      };
    case "user_transcript":
    case "agent_response":
      return {
        ...state,
        messages: mergeConversationMessages(state.messages, [action.message]),
        greetingLocked:
          action.type === "agent_response" &&
          state.greetingLocked &&
          action.message.turnSequence === 0
            ? false
            : state.greetingLocked,
        greetingStarted:
          action.type === "agent_response" &&
          state.greetingLocked &&
          action.message.turnSequence === 0
            ? true
            : state.greetingStarted,
      };
    case "hint":
      if (
        state.hint &&
        action.hint.turnSequence < state.hint.turnSequence
      ) {
        return state;
      }
      return {
        ...state,
        hint: action.hint,
      };
    case "agent_state": {
      if (
        action.state === "speaking" &&
        action.turnSequence === 0 &&
        state.greetingLocked
      ) {
        return {
          ...state,
          greetingStarted: true,
        };
      }
      if (
        state.greetingLocked &&
        state.greetingStarted &&
        action.turnSequence === 0 &&
        (action.state === "idle" || action.state === "listening")
      ) {
        return {
          ...state,
          greetingLocked: false,
        };
      }
      return state;
    }
    case "connection_lost":
      return {
        ...state,
        connectionLost: true,
      };
    case "session_complete":
      return {
        ...state,
        completed: true,
      };
    default:
      return state;
  }
}
