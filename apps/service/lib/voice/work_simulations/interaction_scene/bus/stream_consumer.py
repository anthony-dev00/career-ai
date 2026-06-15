"""Stream-to-websocket message mapping for session event packets."""

from __future__ import annotations

from typing import Any

from ..types.bus_packets import StreamPacketRecord


def packet_to_frontend_ws_message(record: StreamPacketRecord) -> dict[str, Any] | None:
    payload = record.envelope.payload or {}
    frontend_ws_message = payload.get("frontend_ws_message")
    if isinstance(frontend_ws_message, dict) and frontend_ws_message.get("type"):
        return frontend_ws_message
    frontend_event = payload.get("frontend_event")
    if isinstance(frontend_event, dict) and frontend_event.get("type"):
        return {"type": "event", "event": frontend_event}
    return None
