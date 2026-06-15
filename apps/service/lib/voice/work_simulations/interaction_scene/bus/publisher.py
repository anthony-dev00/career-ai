"""Packet publishing helpers for interaction scene internal bus streams."""

from __future__ import annotations

from loguru import logger
from typing import Any

from .envelope import new_envelope
from .packet_names import PacketType
from ..redis.stream_store import append_scoring_request_packet, append_session_event_packet
from ..types.bus_packets import BusPacketEnvelope

async def publish_session_packet(
    *,
    packet_type: PacketType | str,
    source: str,
    session_id: str,
    scene_id: str | None = None,
    user_id: str | None = None,
    payload: dict[str, Any] | None = None,
    trace_id: str | None = None,
) -> BusPacketEnvelope:
    envelope = new_envelope(
        packet_type=str(packet_type),
        source=source,  # type: ignore[arg-type]
        payload=payload,
        session_id=session_id,
        scene_id=scene_id,
        user_id=user_id,
        trace_id=trace_id,
    )
    await append_session_event_packet(session_id, envelope)
    logger.debug(
        "Published interaction session packet (packet_type={}, source={}, session_id={}, scene_id={}, user_id={}, payload_keys={}, trace_id={})",
        packet_type,
        source,
        session_id,
        scene_id,
        user_id,
        sorted(payload.keys()) if payload else [],
        trace_id,
    )
    return envelope


async def publish_frontend_domain_event(
    *,
    packet_type: PacketType | str,
    source: str,
    session_id: str,
    scene_id: str,
    user_id: str,
    event: dict[str, Any],
    extra_payload: dict[str, Any] | None = None,
) -> BusPacketEnvelope:
    payload = {"frontend_event": event}
    if extra_payload:
        payload.update(extra_payload)
        
    return await publish_session_packet(
        packet_type=packet_type,
        source=source,
        session_id=session_id,
        scene_id=scene_id,
        user_id=user_id,
        payload=payload,
    )


async def publish_scoring_request_packet(
    *,
    packet_type: PacketType | str,
    source: str,
    session_id: str,
    scene_id: str,
    user_id: str,
    payload: dict[str, Any],
) -> BusPacketEnvelope:
    envelope = new_envelope(
        packet_type=str(packet_type),
        source=source,  # type: ignore[arg-type]
        payload=payload,
        session_id=session_id,
        scene_id=scene_id,
        user_id=user_id,
    )
    await append_scoring_request_packet(envelope)
    return envelope
