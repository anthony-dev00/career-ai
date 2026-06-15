"""Pydantic models for session/connect/snapshot responses."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class SessionLimits(BaseModel):
    maxTurns: int
    maxDurationSec: int


class SessionDescriptor(BaseModel):
    sessionId: str
    sceneId: str
    userId: str
    status: str
    limits: SessionLimits
    startedAt: str
    transport: str = "livekit_room"


class LiveKitConnectInfo(BaseModel):
    url: str
    roomName: str
    token: str
    participantIdentity: str


class WsConnectInfo(BaseModel):
    url: str


class InteractionConnectResponse(BaseModel):
    session: SessionDescriptor
    livekit: LiveKitConnectInfo
    ws: WsConnectInfo


class InteractionSnapshotResponse(BaseModel):
    session: SessionDescriptor
    history: list[dict[str, Any]] = Field(default_factory=list)
    objectiveState: dict[str, Any] = Field(default_factory=dict)
    objectives: list[dict[str, Any]] = Field(default_factory=list)
    turnsTaken: int = 0
    currentHint: dict[str, Any] | None = None


class InteractionEndResponse(BaseModel):
    sessionId: str
    status: str


class ObjectiveSummary(BaseModel):
    id: str
    order: int
    label: str
    description: str | None = None
    completionSignal: str | None = None


class RubricItemSummary(BaseModel):
    id: str
    key: str
    description: str
    weight: int


class InteractionSceneContent(BaseModel):
    sceneId: str
    interactionId: str
    title: str | None = None
    sceneDescriptionMarkdown: str | None = None
    personaName: str
    personaRole: str | None = None
    personaStyle: str | None = None
    briefingOpening: str
    briefingSummary: str | None = None
    briefingSetting: str | None = None
    voiceId: str | None = None
    voiceModelId: str | None = None
    maxTurns: int
    maxDurationSec: int
    objectives: list[ObjectiveSummary] = Field(default_factory=list)
    rubric: list[RubricItemSummary] = Field(default_factory=list)
