"""Helpers to publish scoring request packets immediately after audio is persisted."""

from __future__ import annotations

from .packet_bridge_contract import (
    TranscriptScoringRequestPayload,
    TurnAudioScoringRequestPayload,
)
from ..bus.packet_names import PacketType
from ..bus.publisher import publish_scoring_request_packet


async def publish_turn_audio_scoring_request(
    payload: TurnAudioScoringRequestPayload,
    *,
    user_id: str,
    source: str = "api",
) -> None:
    await publish_scoring_request_packet(
        packet_type=PacketType.SCORING_TURN_AUDIO_REQUESTED,
        source=source,
        session_id=payload.sessionId,
        scene_id=payload.sceneId,
        user_id=user_id,
        payload=payload.model_dump(mode="json"),
    )


async def publish_transcript_scoring_request(
    payload: TranscriptScoringRequestPayload,
    *,
    user_id: str,
    source: str = "api",
) -> None:
    await publish_scoring_request_packet(
        packet_type=PacketType.SCORING_TRANSCRIPT_REQUESTED,
        source=source,
        session_id=payload.sessionId,
        scene_id=payload.sceneId,
        user_id=user_id,
        payload=payload.model_dump(mode="json"),
    )

