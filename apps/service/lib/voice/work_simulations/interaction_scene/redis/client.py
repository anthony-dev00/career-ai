"""Shared Redis client for the interaction scene feature."""

from __future__ import annotations

import asyncio
import redis.asyncio as redis

from ..constants import REDIS_URL

_redis_client: redis.Redis | None = None
_redis_loop: asyncio.AbstractEventLoop | None = None


async def get_redis() -> redis.Redis:
    global _redis_client, _redis_loop

    current_loop = asyncio.get_running_loop()
    if _redis_client is not None and _redis_loop is not current_loop:
        # Redis asyncio clients are tied to their creating loop. Celery tasks use
        # asyncio.run(), which creates a fresh loop per task, so recreate here.
        try:
            await _redis_client.aclose()
        except Exception:
            pass
        _redis_client = None
        _redis_loop = None

    if _redis_client is None:
        _redis_client = redis.from_url(REDIS_URL, decode_responses=True)
        _redis_loop = current_loop

    return _redis_client
