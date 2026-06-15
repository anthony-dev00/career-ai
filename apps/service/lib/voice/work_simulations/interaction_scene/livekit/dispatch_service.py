"""LiveKit agent dispatch helpers."""

from __future__ import annotations

from loguru import logger

from ..constants import (
    LIVEKIT_API_KEY,
    LIVEKIT_API_SECRET,
    LIVEKIT_INTERACTION_AGENT_NAME,
    LIVEKIT_URL,
)

def _is_room_not_found_error(exc: Exception) -> bool:
    code = str(getattr(exc, "code", "")).lower()
    message = str(exc).lower()
    return (
        code == "not_found"
        or "not_found" in message
        or "not found" in message
        or "room does not exist" in message
    )


async def ensure_interaction_agent_dispatch(*, room_name: str, metadata: str = "") -> bool:
    """
    Ensure there is an explicit agent dispatch for the interaction worker in the room.

    Returns True when a dispatch exists (created or already present), False when dispatching
    is skipped due to missing config or failure.
    """
    requested_agent_name = str(LIVEKIT_INTERACTION_AGENT_NAME or "").strip()
    if not requested_agent_name:
        logger.warning(
            "Skipping LiveKit dispatch because requested agent_name is empty (room={})",
            room_name,
        )
        return False
    if not (LIVEKIT_URL and LIVEKIT_API_KEY and LIVEKIT_API_SECRET):
        logger.warning(
            "Skipping LiveKit dispatch (missing URL/API credentials) for room={}",
            room_name,
        )
        return False

    logger.info(
        "Ensuring LiveKit agent dispatch (room={}, agent={}, metadata_present={})",
        room_name,
        requested_agent_name,
        bool(metadata),
    )
    if metadata:
        logger.debug(
            "LiveKit dispatch metadata prepared (room={}, metadata={})",
            room_name,
            metadata,
        )

    try:
        from livekit import api  # type: ignore
    except Exception:
        logger.exception("livekit.api import failed while dispatching room={}", room_name)
        return False

    try:
        async with api.LiveKitAPI(
            url=LIVEKIT_URL,
            api_key=LIVEKIT_API_KEY,
            api_secret=LIVEKIT_API_SECRET,
        ) as lkapi:
            # Dispatch APIs require the room to exist; create it idempotently.
            try:
                await lkapi.room.create_room(
                    api.CreateRoomRequest(
                        name=room_name,
                        empty_timeout=10 * 60,
                    )
                )
                logger.debug("Created LiveKit room for dispatch (room={})", room_name)
            except Exception as exc:
                code = getattr(exc, "code", "")
                message = str(exc).lower()
                if code == "already_exists" or "already exists" in message:
                    logger.debug(
                        "LiveKit room already exists for dispatch (room={})", room_name
                    )
                else:
                    raise

            req = api.CreateAgentDispatchRequest(
                agent_name=requested_agent_name,
                room=room_name,
                metadata=metadata,
            )
            logger.debug(
                "Creating LiveKit agent dispatch request (room={}, agent={})",
                room_name,
                requested_agent_name,
            )
            created = await lkapi.agent_dispatch.create_dispatch(req)
            logger.info(
                "Created LiveKit agent dispatch (room={}, agent={}, dispatch_id={})",
                room_name,
                requested_agent_name,
                getattr(created, "id", ""),
            )
            return True
    except Exception:
        logger.exception(
            "Failed to create LiveKit dispatch (room={}, agent={})",
            room_name,
            requested_agent_name,
        )
        return False


async def delete_interaction_room(*, room_name: str) -> bool:
    if not (LIVEKIT_URL and LIVEKIT_API_KEY and LIVEKIT_API_SECRET):
        logger.warning(
            "Skipping LiveKit room deletion (missing URL/API credentials) for room={}",
            room_name,
        )
        return False

    try:
        from livekit import api  # type: ignore
    except Exception:
        logger.exception("livekit.api import failed while deleting room={}", room_name)
        return False

    try:
        async with api.LiveKitAPI(
            url=LIVEKIT_URL,
            api_key=LIVEKIT_API_KEY,
            api_secret=LIVEKIT_API_SECRET,
        ) as lkapi:
            await lkapi.room.delete_room(api.DeleteRoomRequest(room=room_name))
            logger.info("Deleted LiveKit room (room={})", room_name)
            return True
    except Exception as exc:
        if _is_room_not_found_error(exc):
            logger.debug("LiveKit room already absent during delete (room={})", room_name)
            return True
        logger.exception("Failed to delete LiveKit room (room={})", room_name)
        return False
