"""Typed internal Redis bus packet models."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


BusPacketSource = Literal[
    "api",
    "ws",
    "livekit_worker",
    "bullmq_worker",
    "scoring",
    "hints",
]


class BusPacketEnvelope(BaseModel):
    packet_type: str
    packet_version: Literal[1] = 1
    packet_id: str
    trace_id: str | None = None
    occurred_at_ms: int
    source: BusPacketSource
    scene_id: str | None = None
    session_id: str | None = None
    user_id: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)


class StreamPacketRecord(BaseModel):
    redis_id: str
    envelope: BusPacketEnvelope

