"""WebSocket packet models for the interaction scene voice routes."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class WsClientPacket(BaseModel):
    type: str
    payload: dict[str, Any] = Field(default_factory=dict)


class WsSessionReadyPacket(BaseModel):
    type: Literal["session.ready"] = "session.ready"
    session: dict[str, Any]
    objectives: list[dict[str, Any]] = Field(default_factory=list)
    connectionId: str
    connectionCount: int = 1
    history: list[dict[str, Any]]
    objectiveState: dict[str, Any] = Field(default_factory=dict)
    turnsTaken: int = 0
    isNew: bool = False


class WsPresencePacket(BaseModel):
    type: Literal["presence"] = "presence"
    event: Literal["joined", "left"]
    connectionId: str
    userId: str
    connectionCount: int
    self: bool = False


class WsEventPacket(BaseModel):
    type: Literal["event"] = "event"
    event: dict[str, Any]


class WsErrorPacket(BaseModel):
    type: Literal["error"] = "error"
    code: str
    message: str


class WsPongPacket(BaseModel):
    type: Literal["pong"] = "pong"
    timestamp: int
