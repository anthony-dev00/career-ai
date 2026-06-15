import assert from "node:assert/strict";

import { ParticipantKind } from "livekit-client";

import { routeRemoteAudioTrack } from "@/components/simulation/scenes/InteractionScene/Call/livekit-audio-routing";

test("ignores the local participant audio track", () => {
  const decision = routeRemoteAudioTrack({
    participantIdentity: "user-1",
    participantKind: ParticipantKind.STANDARD,
    participantIsAgent: false,
    localParticipantIdentity: "user-1",
    lockedRemoteIdentity: null,
  });

  assert.equal(decision.accept, false);
  assert.equal(decision.reason, "self");
});

test("accepts an explicit agent participant and locks to it", () => {
  const decision = routeRemoteAudioTrack({
    participantIdentity: "agent-1",
    participantKind: ParticipantKind.AGENT,
    participantIsAgent: true,
    localParticipantIdentity: "user-1",
    lockedRemoteIdentity: null,
  });

  assert.equal(decision.accept, true);
  assert.equal(decision.reason, "agent");
  assert.equal(decision.nextLockedIdentity, "agent-1");
});

test("accepts the first non-self remote participant as a fallback audio source", () => {
  const decision = routeRemoteAudioTrack({
    participantIdentity: "remote-1",
    participantKind: ParticipantKind.STANDARD,
    participantIsAgent: false,
    localParticipantIdentity: "user-1",
    lockedRemoteIdentity: null,
  });

  assert.equal(decision.accept, true);
  assert.equal(decision.reason, "fallback-remote");
  assert.equal(decision.nextLockedIdentity, "remote-1");
});

test("ignores additional remote participants after the audio source is locked", () => {
  const decision = routeRemoteAudioTrack({
    participantIdentity: "remote-2",
    participantKind: ParticipantKind.STANDARD,
    participantIsAgent: false,
    localParticipantIdentity: "user-1",
    lockedRemoteIdentity: "remote-1",
  });

  assert.equal(decision.accept, false);
  assert.equal(decision.reason, "other-remote");
  assert.equal(decision.nextLockedIdentity, "remote-1");
});
