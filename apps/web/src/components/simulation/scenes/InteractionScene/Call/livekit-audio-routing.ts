import { ParticipantKind } from "livekit-client";

type RouteRemoteAudioTrackArgs = {
  participantIdentity: string | null;
  participantKind: unknown;
  participantIsAgent: boolean;
  localParticipantIdentity: string;
  lockedRemoteIdentity: string | null;
};

export type RemoteAudioRoutingDecision =
  | {
      accept: false;
      nextLockedIdentity: string | null;
      reason: "self" | "other-remote";
    }
  | {
      accept: true;
      nextLockedIdentity: string | null;
      reason: "agent" | "fallback-remote";
    };

export function routeRemoteAudioTrack({
  participantIdentity,
  participantKind,
  participantIsAgent,
  localParticipantIdentity,
  lockedRemoteIdentity,
}: RouteRemoteAudioTrackArgs): RemoteAudioRoutingDecision {
  if (participantIdentity === localParticipantIdentity) {
    return {
      accept: false,
      nextLockedIdentity: lockedRemoteIdentity,
      reason: "self",
    };
  }

  const isAgentParticipant =
    participantIsAgent || participantKind === ParticipantKind.AGENT;

  if (lockedRemoteIdentity && participantIdentity) {
    if (lockedRemoteIdentity !== participantIdentity) {
      return {
        accept: false,
        nextLockedIdentity: lockedRemoteIdentity,
        reason: "other-remote",
      };
    }
    return {
      accept: true,
      nextLockedIdentity: lockedRemoteIdentity,
      reason: isAgentParticipant ? "agent" : "fallback-remote",
    };
  }

  if (participantIdentity) {
    return {
      accept: true,
      nextLockedIdentity: participantIdentity,
      reason: isAgentParticipant ? "agent" : "fallback-remote",
    };
  }

  return {
    accept: true,
    nextLockedIdentity: lockedRemoteIdentity,
    reason: isAgentParticipant ? "agent" : "fallback-remote",
  };
}
