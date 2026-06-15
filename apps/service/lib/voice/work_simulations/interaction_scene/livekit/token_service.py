"""LiveKit token minting helpers with a non-throwing fallback for local scaffolding."""

from __future__ import annotations

from loguru import logger
import os
import time
from dataclasses import dataclass

from ..constants import LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_URL

@dataclass(slots=True)
class LiveKitTokenBundle:
    url: str
    room_name: str
    token: str
    participant_identity: str


def _fallback_token(session_id: str, user_id: str) -> str:
    return f"dev-livekit-token::{session_id}::{user_id}::{int(time.time())}"


def issue_participant_token(*, session_id: str, user_id: str) -> LiveKitTokenBundle:
    room_name = f"interaction_{session_id}"
    participant_identity = f"user_{user_id}"
    logger.debug(
        "LiveKit token request (session_id={}, room={}, url_set={}, key_set={}, secret_set={}, env_key_set={}, env_secret_set={})",
        session_id,
        room_name,
        bool(LIVEKIT_URL),
        bool(LIVEKIT_API_KEY),
        bool(LIVEKIT_API_SECRET),
        bool(os.getenv("LIVEKIT_API_KEY")),
        bool(os.getenv("LIVEKIT_API_SECRET")),
    )

    if LIVEKIT_URL and LIVEKIT_API_KEY and LIVEKIT_API_SECRET:
        try:
            # Optional import so the service can boot before LiveKit deps are installed.
            from livekit.api import AccessToken, VideoGrants  # type: ignore
            logger.debug("Imported livekit.api successfully for JWT minting")

            grants = VideoGrants(room_join=True, room=room_name)
            token = (
                AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET)
                .with_identity(participant_identity)
                .with_grants(grants)
                .to_jwt()
            )
            logger.debug(
                "Minted LiveKit JWT successfully (session_id={}, token_prefix={}...)",
                session_id,
                token[:12],
            )
            return LiveKitTokenBundle(
                url=LIVEKIT_URL,
                room_name=room_name,
                token=token,
                participant_identity=participant_identity,
            )
        except Exception:
            logger.exception(
                "Failed to mint LiveKit JWT for session {}; falling back to placeholder token",
                session_id,
            )
            # Fall through to a deterministic development placeholder.
            pass

    if not LIVEKIT_URL:
        logger.warning(
            "LIVEKIT_URL is not configured; returning placeholder LiveKit token for session {}",
            session_id,
        )
    elif not LIVEKIT_API_KEY or not LIVEKIT_API_SECRET:
        logger.warning(
            "LIVEKIT API credentials are missing; returning placeholder LiveKit token for session {}",
            session_id,
        )
    logger.debug(
        "Returning placeholder LiveKit token (session_id={}, room={}, url={})",
        session_id,
        room_name,
        LIVEKIT_URL or "<empty>",
    )

    return LiveKitTokenBundle(
        url=LIVEKIT_URL,
        room_name=room_name,
        token=_fallback_token(session_id=session_id, user_id=user_id),
        participant_identity=participant_identity,
    )
