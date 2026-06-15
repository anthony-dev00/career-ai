"""Helpers for constructing bus packet envelopes."""

from __future__ import annotations

import time
import uuid
from typing import Any

from ..types.bus_packets import BusPacketEnvelope, BusPacketSource


def new_envelope(
    *,
    packet_type: str,
    source: BusPacketSource,
    payload: dict[str, Any] | None = None,
    scene_id: str | None = None,
    session_id: str | None = None,
    user_id: str | None = None,
    trace_id: str | None = None,
) -> BusPacketEnvelope:
    return BusPacketEnvelope(
        packet_type=packet_type,
        packet_id=str(uuid.uuid4()),
        trace_id=trace_id,
        occurred_at_ms=int(time.time() * 1000),
        source=source,
        scene_id=scene_id,
        session_id=session_id,
        user_id=user_id,
        payload=payload or {},
    )

