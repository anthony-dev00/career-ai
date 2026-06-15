"""Redis runtime/session state storage with 7-day TTL refresh."""

from __future__ import annotations

import json
from typing import Any

from ..constants import REDIS_FEATURE_TTL_SECONDS
from .client import get_redis
from .keys import scene_user_active_session_key, session_runtime_key


async def _expire(key: str) -> None:
    redis = await get_redis()
    await redis.expire(key, REDIS_FEATURE_TTL_SECONDS)


async def put_session_runtime(session_id: str, data: dict[str, Any]) -> None:
    redis = await get_redis()
    key = session_runtime_key(session_id)
    mapping = {k: json.dumps(v) for k, v in data.items()}
    if mapping:
        await redis.hset(key, mapping=mapping)
    await _expire(key)


async def get_session_runtime(session_id: str) -> dict[str, Any]:
    redis = await get_redis()
    key = session_runtime_key(session_id)
    raw = await redis.hgetall(key)
    await _expire(key)
    parsed: dict[str, Any] = {}
    for k, v in raw.items():
        if v is None:
            parsed[k] = None
            continue
        try:
            parsed[k] = json.loads(v)
        except Exception:
            parsed[k] = v
    return parsed


async def set_active_session_for_scene_user(scene_id: str, user_id: str, session_id: str) -> None:
    redis = await get_redis()
    key = scene_user_active_session_key(scene_id, user_id)
    await redis.set(key, session_id, ex=REDIS_FEATURE_TTL_SECONDS)


async def get_active_session_for_scene_user(scene_id: str, user_id: str) -> str | None:
    redis = await get_redis()
    key = scene_user_active_session_key(scene_id, user_id)
    value = await redis.get(key)
    if value:
        await _expire(key)
    return value


async def clear_active_session_for_scene_user(scene_id: str, user_id: str) -> None:
    redis = await get_redis()
    await redis.delete(scene_user_active_session_key(scene_id, user_id))


async def touch_runtime(session_id: str, scene_id: str | None = None, user_id: str | None = None) -> None:
    await _expire(session_runtime_key(session_id))
    if scene_id and user_id:
        await _expire(scene_user_active_session_key(scene_id, user_id))


async def remove_session_runtime_fields(session_id: str, *fields: str) -> None:
    if not fields:
        return
    redis = await get_redis()
    key = session_runtime_key(session_id)
    await redis.hdel(key, *fields)
    await _expire(key)
