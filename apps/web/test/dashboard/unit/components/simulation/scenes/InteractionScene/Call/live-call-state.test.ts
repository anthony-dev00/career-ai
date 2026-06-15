import assert from "node:assert/strict";

import {
  createInitialLiveCallUIState,
  reduceLiveCallUIState,
} from "@/components/simulation/scenes/InteractionScene/Call/live-call-state";
import { mergeConversationMessages } from "@/components/simulation/scenes/InteractionScene/Call/utils";

test("new sessions start with the greeting mic lock when no history is delivered", () => {
  const state = reduceLiveCallUIState(createInitialLiveCallUIState(), {
    type: "session.ready",
    messages: [],
    isNew: true,
  });

  assert.equal(state.greetingLocked, true);
  assert.equal(state.greetingStarted, false);
  assert.deepEqual(state.messages, []);
});

test("the greeting mic lock only clears after greeting turn zero finishes speaking", () => {
  let state = reduceLiveCallUIState(createInitialLiveCallUIState(), {
    type: "session.ready",
    messages: [],
    isNew: true,
  });

  state = reduceLiveCallUIState(state, {
    type: "agent_state",
    state: "speaking",
    turnSequence: 0,
  });
  assert.equal(state.greetingLocked, true);
  assert.equal(state.greetingStarted, true);

  state = reduceLiveCallUIState(state, {
    type: "agent_state",
    state: "idle",
    turnSequence: 1,
  });
  assert.equal(state.greetingLocked, true);

  state = reduceLiveCallUIState(state, {
    type: "agent_state",
    state: "listening",
    turnSequence: 0,
  });
  assert.equal(state.greetingLocked, false);
});

test("a delivered greeting reply unlocks the mic even if the speaking state packet was missed", () => {
  let state = reduceLiveCallUIState(createInitialLiveCallUIState(), {
    type: "session.ready",
    messages: [],
    isNew: true,
  });

  state = reduceLiveCallUIState(state, {
    type: "agent_response",
    message: {
      id: "agent-0",
      turnId: "turn-greeting",
      speaker: "agent",
      text: "Welcome to the scene.",
      turnSequence: 0,
      timestamp: 1000,
      voiceId: "voice-1",
    },
  });

  assert.equal(state.greetingStarted, true);
  assert.equal(state.greetingLocked, false);
});

test("agent replies and hints update live transcript state without local audio queue state", () => {
  let state = reduceLiveCallUIState(createInitialLiveCallUIState(), {
    type: "session.ready",
    messages: [],
    isNew: false,
  });

  state = reduceLiveCallUIState(state, {
    type: "user_transcript",
    message: {
      id: "user-1",
      speaker: "user",
      text: "Hello",
      turnSequence: 1,
      timestamp: 1000,
    },
  });
  state = reduceLiveCallUIState(state, {
    type: "agent_response",
    message: {
      id: "agent-1",
      turnId: "turn-1",
      speaker: "agent",
      text: "Hi there.",
      turnSequence: 1,
      timestamp: 2000,
      voiceId: "voice-1",
    },
  });
  state = reduceLiveCallUIState(state, {
    type: "hint",
    hint: {
      type: "hint",
      text: "Ask one more discovery question.",
      items: ["Ask one more discovery question."],
      turnSequence: 1,
      stage: "agent",
    },
  });

  assert.equal(state.messages.length, 2);
  assert.equal(state.messages[0]?.speaker, "user");
  assert.equal(state.messages[1]?.speaker, "agent");
  assert.equal(state.hint?.text, "Ask one more discovery question.");
});

test("connection loss and session completion set the terminal live-call flags", () => {
  let state = createInitialLiveCallUIState();
  state = reduceLiveCallUIState(state, { type: "connection_lost" });
  state = reduceLiveCallUIState(state, { type: "session_complete" });

  assert.equal(state.connectionLost, true);
  assert.equal(state.completed, true);
});

test("result snapshots can merge audio urls back onto delivered agent turns", () => {
  const merged = mergeConversationMessages(
    [
      {
        id: "agent-1",
        turnId: "turn-1",
        speaker: "agent",
        text: "Here is the spoken reply.",
        turnSequence: 1,
        timestamp: 1000,
      },
    ],
    [
      {
        id: "agent-1-snapshot",
        turnId: "turn-1",
        speaker: "agent",
        text: "Here is the spoken reply.",
        turnSequence: 1,
        timestamp: 1000,
        audioUrl: "/voice/v1/work-simulations/interaction-scenes/audio/abc123",
      },
    ],
  );

  assert.equal(merged.length, 1);
  assert.equal(
    merged[0]?.audioUrl,
    "/voice/v1/work-simulations/interaction-scenes/audio/abc123",
  );
});

test("live agent transcript merges into the later persisted agent turn with a turn id", () => {
  const merged = mergeConversationMessages(
    [
      {
        id: "agent-live-1",
        speaker: "agent",
        text: "Here is the",
        turnSequence: 1,
        timestamp: 1000,
        isLive: true,
      },
    ],
    [
      {
        id: "agent-turn-1",
        turnId: "turn-1",
        speaker: "agent",
        text: "Here is the completed reply.",
        turnSequence: 1,
        timestamp: 1200,
        audioUrl: "/voice/v1/work-simulations/interaction-scenes/audio/turn-1",
      },
    ],
  );

  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.turnId, "turn-1");
  assert.equal(merged[0]?.text, "Here is the completed reply.");
  assert.equal(
    merged[0]?.audioUrl,
    "/voice/v1/work-simulations/interaction-scenes/audio/turn-1",
  );
  assert.equal(merged[0]?.isLive, false);
});

test("finalized transcript replaces matching live bubble even when sequence drifts by one", () => {
  const merged = mergeConversationMessages(
    [
      {
        id: "user-live-5",
        speaker: "user",
        text: "Clues about your mom.",
        turnSequence: 5,
        timestamp: 1000,
        isLive: true,
      },
    ],
    [
      {
        id: "user-turn-6",
        turnId: "turn-6",
        speaker: "user",
        text: "Clues about your mom.",
        turnSequence: 6,
        timestamp: 1400,
      },
    ],
  );

  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.turnId, "turn-6");
  assert.equal(merged[0]?.text, "Clues about your mom.");
  assert.equal(merged[0]?.isLive, false);
});

test("finalized user transcript promotes an existing no-turnId bubble even after live state ended", () => {
  const merged = mergeConversationMessages(
    [
      {
        id: "user-stream-final-no-id",
        speaker: "user",
        text: "Many users report slowness and CPU spike.",
        turnSequence: 8,
        timestamp: 1000,
        isLive: false,
      },
    ],
    [
      {
        id: "user-turn-9",
        turnId: "turn-9",
        speaker: "user",
        text: "Many users report slowness and CPU spike.",
        turnSequence: 9,
        timestamp: 1300,
      },
    ],
  );

  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.turnId, "turn-9");
  assert.equal(merged[0]?.text, "Many users report slowness and CPU spike.");
  assert.equal(merged[0]?.isLive, false);
});

test("latest live agent transcript can replace an older longer live draft", () => {
  const merged = mergeConversationMessages(
    [
      {
        id: "agent-live-1",
        speaker: "agent",
        text: "This is a very long stale aggregated transcript from a prior stream.",
        turnSequence: 2,
        timestamp: 1000,
        isLive: true,
      },
    ],
    [
      {
        id: "agent-live-2",
        speaker: "agent",
        text: "Fresh reply chunk.",
        turnSequence: 2,
        timestamp: 1500,
        isLive: true,
      },
    ],
  );

  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.text, "Fresh reply chunk.");
  assert.equal(merged[0]?.isLive, true);
});

test("non-live no-turnId updates can replace an existing live transcript draft", () => {
  const merged = mergeConversationMessages(
    [
      {
        id: "agent-live-1",
        speaker: "agent",
        text: "Stale draft",
        turnSequence: 3,
        timestamp: 1000,
        isLive: true,
      },
    ],
    [
      {
        id: "agent-live-finalized",
        speaker: "agent",
        text: "Finalized draft without turn id",
        turnSequence: 3,
        timestamp: 1200,
        isLive: false,
      },
    ],
  );

  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.text, "Finalized draft without turn id");
  assert.equal(merged[0]?.isLive, false);
});

test("shorter non-live transcript does not replace a finalized non-live message", () => {
  const merged = mergeConversationMessages(
    [
      {
        id: "agent-final-1",
        speaker: "agent",
        text: "Complete finalized response text.",
        turnSequence: 4,
        timestamp: 1000,
        isLive: false,
      },
    ],
    [
      {
        id: "agent-final-2",
        speaker: "agent",
        text: "Short text",
        turnSequence: 4,
        timestamp: 1100,
        isLive: false,
      },
    ],
  );

  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.text, "Complete finalized response text.");
});
