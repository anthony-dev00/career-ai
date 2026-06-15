"""Constants for the work-simulations interaction scene voice feature."""

from __future__ import annotations

import os

REDIS_FEATURE_TTL_SECONDS = 7 * 24 * 60 * 60  # 7 days
REDIS_LOCK_TTL_SECONDS = int(
    os.getenv("VOICE_INTERACTION_SCENE_LOCK_TTL_SECONDS", "30")
)
REDIS_STREAM_MAXLEN = int(
    os.getenv("VOICE_INTERACTION_SCENE_STREAM_MAXLEN", "5000")
)

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")

SERVICE_URL = os.getenv("SERVICE_URL", "").rstrip("/")

LIVEKIT_URL = os.getenv("LIVEKIT_URL", "").rstrip("/")
LIVEKIT_API_KEY = os.getenv("LIVEKIT_API_KEY", "")
LIVEKIT_API_SECRET = os.getenv("LIVEKIT_API_SECRET", "")
LIVEKIT_INTERACTION_AGENT_NAME = os.getenv(
    "LIVEKIT_INTERACTION_AGENT_NAME",
    "work-simulations-interaction-scene",
)
LIVEKIT_PACKET_SOURCE = "livekit_worker"

SCORING_REQUESTS_STREAM_KEY = (
    "voice:work_simulations:interaction_scene:scoring:requests"
)
SCORING_RESULTS_STREAM_KEY = "voice:work_simulations:interaction_scene:scoring:results"

ACTIVE_SESSION_STATUSES = {"pending", "active"}
TERMINAL_SESSION_STATUSES = {"completed", "cancelled", "timeout", "failed"}
