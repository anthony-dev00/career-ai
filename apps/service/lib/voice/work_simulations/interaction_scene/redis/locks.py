"""Distributed lock utilities for session mutation serialization."""

from __future__ import annotations

import asyncio
import uuid
from contextlib import asynccontextmanager

from ..constants import REDIS_LOCK_TTL_SECONDS
from .client import get_redis
from .keys import scene_user_lock_key, session_lock_key


_UNLOCK_IF_MATCH = """
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
else
  return 0
end
"""


@asynccontextmanager
async def session_lock(session_id: str, *, wait_ms: int = 2000):
    async with _redis_lock(session_lock_key(session_id), wait_ms=wait_ms):
        yield


@asynccontextmanager
async def scene_user_lock(scene_id: str, user_id: str, *, wait_ms: int = 2000):
    async with _redis_lock(scene_user_lock_key(scene_id, user_id), wait_ms=wait_ms):
        yield


@asynccontextmanager
async def _redis_lock(key: str, *, wait_ms: int = 2000):
    redis = await get_redis()
    token = str(uuid.uuid4())
    deadline = asyncio.get_running_loop().time() + (wait_ms / 1000)
    acquired = False
    while asyncio.get_running_loop().time() < deadline:
        acquired = bool(
            await redis.set(key, token, ex=REDIS_LOCK_TTL_SECONDS, nx=True)
        )
        if acquired:
            break
        await asyncio.sleep(0.05)
    if not acquired:
        raise TimeoutError(f"Timed out acquiring session lock for {session_id}")
    try:
        yield
    finally:
        try:
            await redis.eval(_UNLOCK_IF_MATCH, 1, key, token)
        except Exception:
            # Expired lock or Redis issue; safe to ignore during cleanup.
            pass
