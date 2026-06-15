"""Typed payloads exchanged between service scoring packets and the Node bridge."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class TurnAudioScoringRequestPayload(BaseModel):
    sceneId: str
    sessionId: str
    turnId: str
    conversationId: str
    turnSequence: int
    speaker: Literal["user", "agent"]
    audioUrl: str
    audioKey: str | None = None


class TranscriptScoringRequestPayload(BaseModel):
    sceneId: str
    sessionId: str
    conversationId: str
    reason: str = "incremental"

