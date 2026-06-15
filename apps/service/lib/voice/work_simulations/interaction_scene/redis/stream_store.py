"""Redis stream helpers with TTL refresh and MAXLEN trimming."""

from __future__ import annotations

import json
from typing import Iterable

from ..constants import REDIS_FEATURE_TTL_SECONDS, REDIS_STREAM_MAXLEN
from ..types.bus_packets import BusPacketEnvelope, StreamPacketRecord
from .client import get_redis
from .keys import (
    scoring_requests_stream_key,
    session_commands_stream_key,
    session_events_stream_key,
)


async def _xadd_packet(stream_key: str, envelope: BusPacketEnvelope) -> str:
    redis = await get_redis()
    redis_id = await redis.xadd(
        stream_key,
        {"packet": envelope.model_dump_json()},
        maxlen=REDIS_STREAM_MAXLEN,
        approximate=True,
    )
    await redis.expire(stream_key, REDIS_FEATURE_TTL_SECONDS)
    return redis_id


async def append_session_event_packet(session_id: str, envelope: BusPacketEnvelope) -> str:
    return await _xadd_packet(session_events_stream_key(session_id), envelope)


async def append_session_command_packet(
    session_id: str, envelope: BusPacketEnvelope
) -> str:
    return await _xadd_packet(session_commands_stream_key(session_id), envelope)


async def append_scoring_request_packet(envelope: BusPacketEnvelope) -> str:
    return await _xadd_packet(scoring_requests_stream_key(), envelope)


async def read_session_event_packets(
    session_id: str,
    *,
    last_id: str = "$",
    block_ms: int = 1000,
    count: int = 100,
) -> tuple[str, list[StreamPacketRecord]]:
    redis = await get_redis()
    stream_key = session_events_stream_key(session_id)
    rows = await redis.xread({stream_key: last_id}, count=count, block=block_ms)
    await redis.expire(stream_key, REDIS_FEATURE_TTL_SECONDS)
    if not rows:
        return last_id, []

    _, messages = rows[0]
    records: list[StreamPacketRecord] = []
    next_id = last_id
    for redis_id, fields in messages:
        next_id = redis_id
        packet_json = fields.get("packet")
        if not packet_json:
            continue
        envelope = BusPacketEnvelope.model_validate_json(packet_json)
        records.append(StreamPacketRecord(redis_id=redis_id, envelope=envelope))

    return next_id, records


async def touch_session_streams(session_id: str) -> None:
    redis = await get_redis()
    for key in (session_events_stream_key(session_id), session_commands_stream_key(session_id)):
        await redis.expire(key, REDIS_FEATURE_TTL_SECONDS)

