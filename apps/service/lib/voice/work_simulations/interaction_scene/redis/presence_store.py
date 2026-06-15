"""Redis-backed presence state for interaction scene sessions."""

from __future__ import annotations

from ..constants import REDIS_FEATURE_TTL_SECONDS
from .client import get_redis
from .keys import session_presence_key


async def set_presence_count(session_id: str, count: int) -> None:
    redis = await get_redis()
    key = session_presence_key(session_id)
    await redis.hset(key, mapping={"connectionCount": str(count)})
    await redis.expire(key, REDIS_FEATURE_TTL_SECONDS)


async def get_presence_count(session_id: str) -> int:
    redis = await get_redis()
    key = session_presence_key(session_id)
    value = await redis.hget(key, "connectionCount")
    await redis.expire(key, REDIS_FEATURE_TTL_SECONDS)
    return int(value or 0)

