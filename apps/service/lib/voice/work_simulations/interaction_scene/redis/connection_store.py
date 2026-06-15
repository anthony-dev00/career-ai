"""Redis-backed websocket connection metadata for interaction scenes."""

from __future__ import annotations

from typing import Any

from ..constants import REDIS_FEATURE_TTL_SECONDS
from .client import get_redis
from .keys import connection_key, session_connections_key, user_scene_connection_set_key


async def register_connection(
    *,
    connection_id: str,
    session_id: str,
    scene_id: str,
    user_id: str,
    metadata: dict[str, Any] | None = None,
) -> None:
    redis = await get_redis()
    ckey = connection_key(connection_id)
    await redis.hset(
        ckey,
        mapping={
            "connection_id": connection_id,
            "session_id": session_id,
            "scene_id": scene_id,
            "user_id": user_id,
            **{k: str(v) for k, v in (metadata or {}).items()},
        },
    )
    await redis.sadd(session_connections_key(session_id), connection_id)
    await redis.sadd(user_scene_connection_set_key(user_id, scene_id), connection_id)
    for key in (
        ckey,
        session_connections_key(session_id),
        user_scene_connection_set_key(user_id, scene_id),
    ):
        await redis.expire(key, REDIS_FEATURE_TTL_SECONDS)


async def unregister_connection(
    *,
    connection_id: str,
    session_id: str,
    scene_id: str,
    user_id: str,
) -> int:
    redis = await get_redis()
    await redis.delete(connection_key(connection_id))
    await redis.srem(session_connections_key(session_id), connection_id)
    await redis.srem(user_scene_connection_set_key(user_id, scene_id), connection_id)
    for key in (
        session_connections_key(session_id),
        user_scene_connection_set_key(user_id, scene_id),
    ):
        await redis.expire(key, REDIS_FEATURE_TTL_SECONDS)
    return int(await redis.scard(session_connections_key(session_id)))


async def count_session_connections(session_id: str) -> int:
    redis = await get_redis()
    key = session_connections_key(session_id)
    count = int(await redis.scard(key))
    await redis.expire(key, REDIS_FEATURE_TTL_SECONDS)
    return count


async def touch_connection(
    *, connection_id: str, session_id: str, scene_id: str, user_id: str
) -> None:
    redis = await get_redis()
    for key in (
        connection_key(connection_id),
        session_connections_key(session_id),
        user_scene_connection_set_key(user_id, scene_id),
    ):
        await redis.expire(key, REDIS_FEATURE_TTL_SECONDS)

