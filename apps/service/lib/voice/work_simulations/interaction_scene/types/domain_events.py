"""Frontend-facing interaction stream event models (compatible shape)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class InteractionStreamEvent(BaseModel):
    type: str
    sessionId: str | None = None
    turnSequence: int | None = None
    timestamp: int | None = None
    data: dict[str, Any] = Field(default_factory=dict)


class AgentStateEvent(BaseModel):
    type: Literal["agent_state"] = "agent_state"
    sessionId: str
    state: str
    turnSequence: int | None = None
    timestamp: int


class SessionStartedEvent(BaseModel):
    type: Literal["session_started"] = "session_started"
    sessionId: str
    timestamp: int


class SessionCancelledEvent(BaseModel):
    type: Literal["session_cancelled"] = "session_cancelled"
    sessionId: str
    reason: str
    timestamp: int

