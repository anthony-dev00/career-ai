"""Async scoring bridge helpers for the LiveKit interaction agent."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass

import httpx


@dataclass(slots=True)
class PersistedTurnAudio:
    scene_id: str
    session_id: str
    conversation_id: str
    turn_id: str
    turn_sequence: int
    speaker: str
    audio_url: str
    audio_key: str | None
    user_id: str


_INNGEST_EVENT = "simulation/interaction-turn.score"


async def _send_inngest_event(payload: dict) -> None:
    """POST a single event to the Inngest event API."""
    event_key = os.getenv("INNGEST_EVENT_KEY", "")
    base_url = os.getenv("INNGEST_BASE_URL", "https://inn.gs")
    url = f"{base_url.rstrip('/')}/e/{event_key}" if event_key else f"{base_url.rstrip('/')}/e/no-key"

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            url,
            headers={"Content-Type": "application/json"},
            content=json.dumps(payload),
        )
        resp.raise_for_status()


async def enqueue_transcript_scoring(
    *,
    scene_id: str,
    session_id: str,
    user_id: str,
    turn_id: str,
    transcript: str | None = None,
    reason: str = "incremental",
) -> None:
    _ = reason
    await _send_inngest_event({
        "name": _INNGEST_EVENT,
        "data": {
            "sceneId": scene_id,
            "sessionId": session_id,
            "userId": user_id,
            "turnId": turn_id,
            "transcript": transcript,
            "audioUrl": None,
        },
    })


async def enqueue_turn_audio_scoring(turn: PersistedTurnAudio) -> None:
    if (turn.speaker or "").lower() != "user":
        return
    await _send_inngest_event({
        "name": _INNGEST_EVENT,
        "data": {
            "sceneId": turn.scene_id,
            "sessionId": turn.session_id,
            "userId": turn.user_id,
            "turnId": turn.turn_id,
            "transcript": None,
            "audioUrl": turn.audio_url,
        },
    })
