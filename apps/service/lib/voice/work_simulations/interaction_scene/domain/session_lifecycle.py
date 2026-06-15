"""Session lifecycle orchestration for the interaction scene voice service."""

from __future__ import annotations

import datetime as dt
from loguru import logger
from typing import Any

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from middleware.auth import CurrentOrganizationContext

from ..bus.packet_names import PacketType
from ..bus.publisher import publish_frontend_domain_event, publish_session_packet
from ..livekit.dispatch_service import (
    delete_interaction_room,
    ensure_interaction_agent_dispatch,
)
from ..livekit.token_service import issue_participant_token
from ..persistence.session_repo import (
    create_session,
    find_active_session_for_user_interaction,
    find_latest_session_for_user_interaction,
    get_interaction_by_id,
    get_session_owned,
    list_turns_for_session,
    list_turns_for_interaction_user,
    update_session_status,
)
from ..redis.connection_store import count_session_connections
from ..redis.locks import scene_user_lock, session_lock
from ..redis.runtime_store import (
    clear_active_session_for_scene_user,
    get_active_session_for_scene_user,
    get_session_runtime,
    put_session_runtime,
    set_active_session_for_scene_user,
    touch_runtime,
)
from ..types.session_models import (
    InteractionConnectResponse,
    InteractionEndResponse,
    InteractionSnapshotResponse,
    LiveKitConnectInfo,
    SessionDescriptor,
    SessionLimits,
    WsConnectInfo,
)
from .objectives import normalize_objective_state
from .scene_loader import default_objective_state, load_interaction_scene_content

_LEGACY_RUNTIME_FIELDS = {
    "pending_agent_delivery",
    "pending_completion",
    "storage_base_path",
}


def _now_iso(value: dt.datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=dt.timezone.utc)
    else:
        value = value.astimezone(dt.timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


def _to_session_descriptor(session, scene_id: str) -> SessionDescriptor:
    started_at = session.started_at or session.created_at or dt.datetime.now(dt.timezone.utc)
    return SessionDescriptor(
        sessionId=session.id,
        sceneId=scene_id,
        userId=session.user_id,
        status=session.status,
        limits=SessionLimits(
            maxTurns=session.max_turns,
            maxDurationSec=session.max_duration_sec,
        ),
        startedAt=_now_iso(started_at),
        transport="livekit_room",
    )


def _turn_to_history_item(turn) -> dict[str, Any]:
    speaker = "agent" if turn.speaker == "agent" else "user"
    text = (turn.transcript or "").strip()
    is_agent = speaker == "agent"
    timestamp_ms = (
        int(turn.created_at.timestamp() * 1000)
        if getattr(turn, "created_at", None)
        else None
    )
    return {
        "id": turn.id,
        "turnId": turn.id,
        "speaker": speaker,
        "turnSequence": turn.sequence,
        "text": text if text else ("(audio message)" if turn.audio_url else ""),
        "audioUrl": turn.audio_url,
        "voiceId": turn.voice_id if is_agent else None,
        "timestamp": timestamp_ms,
    }


def _clean_runtime(runtime: dict[str, Any]) -> dict[str, Any]:
    return {
        key: value
        for key, value in runtime.items()
        if key not in _LEGACY_RUNTIME_FIELDS
    }


async def _filter_visible_turns(
    *,
    session_id: str,
    turns: list[Any],
) -> list[Any]:
    _ = session_id
    return turns


async def _build_snapshot_payload(
    db: AsyncSession, *, scene_id: str, session, scene_content=None
) -> InteractionSnapshotResponse:
    turns = await list_turns_for_interaction_user(
        db,
        interaction_id=session.interaction_id,
        user_id=session.user_id,
    )
    visible_turns = await _filter_visible_turns(session_id=session.id, turns=turns)
    runtime = _clean_runtime(await get_session_runtime(session.id))
    objectives = []
    if scene_content is not None:
        objectives = [obj.model_dump(mode="json") for obj in scene_content.objectives]
    user_turns_taken = sum(
        1 for turn in visible_turns if (turn.speaker or "").lower() != "agent"
    )
    return InteractionSnapshotResponse(
        session=_to_session_descriptor(session, scene_id),
        history=[_turn_to_history_item(turn) for turn in visible_turns],
        objectiveState=session.objective_state or {},
        objectives=objectives,
        turnsTaken=user_turns_taken,
        currentHint=runtime.get("current_hint")
        if isinstance(runtime.get("current_hint"), dict)
        else None,
    )


def _build_ws_url(
    *,
    service_url: str,
    scene_id: str,
) -> str:
    if not service_url:
        # Relative fallback for local reverse proxies.
        return f"/voice/v1/work-simulations/interaction-scenes/scenes/{scene_id}/ws"
    if service_url.startswith("https://"):
        base = "wss://" + service_url[len("https://") :]
    elif service_url.startswith("http://"):
        base = "ws://" + service_url[len("http://") :]
    else:
        base = service_url
    return f"{base}/voice/v1/work-simulations/interaction-scenes/scenes/{scene_id}/ws"


async def connect_or_resume_session(
    *,
    db: AsyncSession,
    org_ctx: CurrentOrganizationContext,
    scene_id: str,
    service_url: str,
) -> tuple[InteractionConnectResponse, bool]:
    logger.info(
        "Interaction connect requested (scene_id={}, user_id={})",
        scene_id,
        org_ctx.user.id,
    )
    scene = await load_interaction_scene_content(db, scene_id=scene_id)

    async with scene_user_lock(scene_id, org_ctx.user.id):
        session = await find_active_session_for_user_interaction(
            db,
            interaction_id=scene.interactionId,
            user_id=org_ctx.user.id,
        )
        is_new = False
        if session is None:
            is_new = True
            latest_session = await find_latest_session_for_user_interaction(
                db,
                interaction_id=scene.interactionId,
                user_id=org_ctx.user.id,
            )
            seeded_objective_state = normalize_objective_state(
                [objective.model_dump(mode="json") for objective in scene.objectives],
                latest_session.objective_state if latest_session else None,
            )
            session = await create_session(
                db,
                interaction_id=scene.interactionId,
                user_id=org_ctx.user.id,
                organization_id=org_ctx.organization.id,
                max_turns=scene.maxTurns,
                max_duration_sec=scene.maxDurationSec,
                objective_state=(
                    seeded_objective_state
                    if seeded_objective_state
                    else default_objective_state(scene)
                ),
            )
            await db.commit()
        else:
            # Keep updated_at fresh on resume.
            session.updated_at = dt.datetime.now(dt.timezone.utc)
            await db.commit()

        logger.info(
            "Interaction session resolved for connect (scene_id={}, session_id={}, user_id={}, is_new={}, session_status={})",
            scene_id,
            session.id,
            org_ctx.user.id,
            is_new,
            session.status,
        )

        async with session_lock(session.id):
            livekit_bundle = issue_participant_token(
                session_id=session.id,
                user_id=org_ctx.user.id,
            )
            await set_active_session_for_scene_user(scene_id, org_ctx.user.id, session.id)
            turns = await list_turns_for_interaction_user(
                db,
                interaction_id=session.interaction_id,
                user_id=org_ctx.user.id,
            )
            runtime = _clean_runtime(await get_session_runtime(session.id))
            dispatch_already_active = (
                bool(runtime.get("livekit_dispatched"))
                and runtime.get("livekit_room_name") == livekit_bundle.room_name
                and not bool(runtime.get("end_requested"))
            )
            logger.debug(
                "Interaction connect runtime before dispatch (session_id={}, scene_id={}, room_name={}, runtime_status={}, livekit_dispatched={}, end_requested={}, turns_taken={})",
                session.id,
                scene_id,
                livekit_bundle.room_name,
                runtime.get("status"),
                runtime.get("livekit_dispatched"),
                runtime.get("end_requested"),
                runtime.get("turns_taken"),
            )
            if dispatch_already_active:
                dispatched = True
                logger.info(
                    "Interaction dispatch already active for connect (session_id={}, room_name={})",
                    session.id,
                    livekit_bundle.room_name,
                )
            else:
                logger.info(
                    "Ensuring LiveKit dispatch for connect (session_id={}, room_name={}, participant_identity={})",
                    session.id,
                    livekit_bundle.room_name,
                    livekit_bundle.participant_identity,
                )
                dispatched = await ensure_interaction_agent_dispatch(
                    room_name=livekit_bundle.room_name,
                    metadata=(
                        f"session_id={session.id};scene_id={scene_id};user_id={org_ctx.user.id}"
                    ),
                )
            turns_taken = sum(
                1 for turn in turns if (turn.speaker or "").lower() != "agent"
            )
            await put_session_runtime(
                session.id,
                {
                    **runtime,
                    "scene_id": scene_id,
                    "user_id": org_ctx.user.id,
                    "status": session.status,
                    "livekit_room_name": livekit_bundle.room_name,
                    "livekit_participant_identity": livekit_bundle.participant_identity,
                    "livekit_dispatched": dispatched,
                    "agent_mode": "livekit_agents_pipeline",
                    "end_requested": False,
                    "ended_reason": None,
                    "resume_state_version": (
                        int(getattr(session, "resume_state_json", {}).get("version", 1))
                        if isinstance(getattr(session, "resume_state_json", None), dict)
                        else 0
                    ),
                    "turns_taken": turns_taken,
                },
            )
            logger.info(
                "Interaction connect runtime updated (session_id={}, scene_id={}, room_name={}, participant_identity={}, dispatched={}, turns_taken={})",
                session.id,
                scene_id,
                livekit_bundle.room_name,
                livekit_bundle.participant_identity,
                dispatched,
                turns_taken,
            )

    if is_new:
        await publish_session_packet(
            packet_type=PacketType.SESSION_STARTED,
            source="api",
            session_id=session.id,
            scene_id=scene_id,
            user_id=org_ctx.user.id,
            payload={"is_new": True},
        )
        await publish_frontend_domain_event(
            packet_type=PacketType.SESSION_STARTED,
            source="api",
            session_id=session.id,
            scene_id=scene_id,
            user_id=org_ctx.user.id,
            event={
                "type": "session_started",
                "sessionId": session.id,
                "timestamp": int(dt.datetime.now(dt.timezone.utc).timestamp() * 1000),
            },
            extra_payload={"is_new": True},
        )

    await publish_session_packet(
        packet_type=PacketType.LIVEKIT_DISPATCH_REQUESTED,
        source="api",
        session_id=session.id,
        scene_id=scene_id,
        user_id=org_ctx.user.id,
        payload={
            "roomName": livekit_bundle.room_name,
            "participantIdentity": livekit_bundle.participant_identity,
        },
    )
    response = InteractionConnectResponse(
        session=_to_session_descriptor(session, scene_id),
        livekit=LiveKitConnectInfo(
            url=livekit_bundle.url,
            roomName=livekit_bundle.room_name,
            token=livekit_bundle.token,
            participantIdentity=livekit_bundle.participant_identity,
        ),
        ws=WsConnectInfo(url=_build_ws_url(service_url=service_url, scene_id=scene_id)),
    )
    logger.info(
        "Interaction connect completed (scene_id={}, session_id={}, user_id={}, room_name={}, is_new={})",
        scene_id,
        session.id,
        org_ctx.user.id,
        livekit_bundle.room_name,
        is_new,
    )
    return response, is_new


async def get_session_snapshot(
    *,
    db: AsyncSession,
    org_ctx: CurrentOrganizationContext,
    session_id: str,
) -> InteractionSnapshotResponse:
    session = await get_session_owned(db, session_id=session_id, user_id=org_ctx.user.id)
    if session is None:
        raise HTTPException(status_code=404, detail="Interaction session not found")

    interaction_row = await get_interaction_by_id(db, session.interaction_id)
    if interaction_row is None:
        raise HTTPException(status_code=404, detail="Interaction record not found")

    scene_id = interaction_row.scene_id
    await touch_runtime(session.id, scene_id=scene_id, user_id=org_ctx.user.id)
    scene_content = await load_interaction_scene_content(db, scene_id=scene_id)
    return await _build_snapshot_payload(
        db, scene_id=scene_id, session=session, scene_content=scene_content
    )


async def get_scene_snapshot_for_ws(
    *,
    db: AsyncSession,
    user_id: str,
    scene_id: str,
) -> tuple[InteractionSnapshotResponse, bool, InteractionSceneContent]:
    logger.debug(
        "Building websocket session snapshot (scene_id={}, user_id={})",
        scene_id,
        user_id,
    )
    scene = await load_interaction_scene_content(db, scene_id=scene_id)
    async with scene_user_lock(scene_id, user_id):
        cached_session_id = await get_active_session_for_scene_user(scene_id, user_id)
        session = None
        if cached_session_id:
            session = await get_session_owned(
                db, session_id=cached_session_id, user_id=user_id
            )

        is_new = False
        if session is None:
            session = await find_active_session_for_user_interaction(
                db, interaction_id=scene.interactionId, user_id=user_id
            )
            if session:
                logger.debug(
                    "Recovered active session for websocket snapshot (scene_id={}, session_id={}, user_id={})",
                    scene_id,
                    session.id,
                    user_id,
                )
                await set_active_session_for_scene_user(scene_id, user_id, session.id)

        if session is None:
            # WS may connect before HTTP connect; create a session so the UI can recover.
            is_new = True
            latest_session = await find_latest_session_for_user_interaction(
                db,
                interaction_id=scene.interactionId,
                user_id=user_id,
            )
            seeded_objective_state = normalize_objective_state(
                [objective.model_dump(mode="json") for objective in scene.objectives],
                latest_session.objective_state if latest_session else None,
            )
            session = await create_session(
                db,
                interaction_id=scene.interactionId,
                user_id=user_id,
                max_turns=scene.maxTurns,
                max_duration_sec=scene.maxDurationSec,
                objective_state=(
                    seeded_objective_state
                    if seeded_objective_state
                    else default_objective_state(scene)
                ),
            )
            await db.commit()
            await set_active_session_for_scene_user(scene_id, user_id, session.id)
            await put_session_runtime(
                session.id,
                {
                    "scene_id": scene_id,
                    "user_id": user_id,
                    "status": session.status,
                    "livekit_room_name": f"interaction_{session.id}",
                    "livekit_participant_identity": f"user_{user_id}",
                    "livekit_dispatched": False,
                    "agent_mode": "livekit_agents_pipeline",
                    "resume_state_version": (
                        int(getattr(session, "resume_state_json", {}).get("version", 1))
                        if isinstance(getattr(session, "resume_state_json", None), dict)
                        else 0
                    ),
                    "turns_taken": 0,
                    "current_hint": None,
                },
            )
            logger.info(
                "Interaction websocket created session before HTTP connect without dispatch (scene_id={}, session_id={}, user_id={}, room_name={}, participant_identity={}, livekit_dispatched={})",
                scene_id,
                session.id,
                user_id,
                f"interaction_{session.id}",
                f"user_{user_id}",
                False,
            )
    snapshot = await _build_snapshot_payload(
        db, scene_id=scene_id, session=session, scene_content=scene
    )
    logger.debug(
        "Built websocket session snapshot (scene_id={}, session_id={}, user_id={}, is_new={}, history_items={})",
        scene_id,
        session.id,
        user_id,
        is_new,
        len(snapshot.history),
    )
    return snapshot, is_new, scene


async def end_session(
    *,
    db: AsyncSession,
    org_ctx: CurrentOrganizationContext,
    session_id: str,
    reason: str = "user_requested",
) -> InteractionEndResponse:
    session = await get_session_owned(db, session_id=session_id, user_id=org_ctx.user.id)
    if session is None:
        raise HTTPException(status_code=404, detail="Interaction session not found")

    interaction_row = await get_interaction_by_id(db, session.interaction_id)
    if interaction_row is None:
        raise HTTPException(status_code=404, detail="Interaction record not found")
    scene_id = interaction_row.scene_id

    logger.info(
        "Interaction session end requested (session_id={}, scene_id={}, user_id={}, reason={}, current_status={})",
        session.id,
        scene_id,
        org_ctx.user.id,
        reason,
        session.status,
    )

    async with session_lock(session.id):
        if session.status not in ("cancelled", "completed", "timeout"):
            await update_session_status(
                db,
                session=session,
                status="cancelled",
                completion_reason=reason,
            )
            await db.commit()
            await publish_frontend_domain_event(
                packet_type=PacketType.SESSION_CANCELLED,
                source="api",
                session_id=session.id,
                scene_id=scene_id,
                user_id=org_ctx.user.id,
                event={
                    "type": "session_cancelled",
                    "sessionId": session.id,
                    "reason": reason,
                    "timestamp": int(dt.datetime.now(dt.timezone.utc).timestamp() * 1000),
                },
            )

        await clear_active_session_for_scene_user(scene_id, org_ctx.user.id)
        runtime = _clean_runtime(await get_session_runtime(session.id))
        await put_session_runtime(
            session.id,
            {
                **runtime,
                "scene_id": scene_id,
                "user_id": org_ctx.user.id,
                "status": "cancelled",
                "end_requested": True,
                "ended_reason": reason,
                "current_hint": None,
            },
        )
        room_name = f"interaction_{session.id}"
        runtime = await get_session_runtime(session.id)
        if isinstance(runtime.get("livekit_room_name"), str) and runtime.get(
            "livekit_room_name"
        ):
            room_name = str(runtime["livekit_room_name"])
        await delete_interaction_room(room_name=room_name)

    logger.info(
        "Interaction session end completed (session_id={}, scene_id={}, user_id={}, reason={}, final_status={}, room_name={})",
        session.id,
        scene_id,
        org_ctx.user.id,
        reason,
        session.status,
        room_name,
    )
    return InteractionEndResponse(sessionId=session.id, status=session.status)


async def build_ws_ready_packet(
    *,
    db: AsyncSession,
    user_id: str,
    scene_id: str,
    is_new_hint: bool | None = None,
) -> dict[str, Any]:
    snapshot, ws_created_new_session, _scene = await get_scene_snapshot_for_ws(
        db=db,
        user_id=user_id,
        scene_id=scene_id,
    )
    session_id = snapshot.session.sessionId
    connection_count = await count_session_connections(session_id)
    logger.debug(
        "Built websocket ready packet (scene_id={}, session_id={}, user_id={}, is_new={}, connection_count={}, turns_taken={})",
        scene_id,
        session_id,
        user_id,
        bool(ws_created_new_session if is_new_hint is None else is_new_hint),
        connection_count,
        snapshot.turnsTaken,
    )
    return {
        "type": "session.ready",
        "session": snapshot.session.model_dump(mode="json"),
        "history": snapshot.history,
        "objectives": snapshot.objectives,
        "objectiveState": snapshot.objectiveState,
        "turnsTaken": snapshot.turnsTaken,
        "currentHint": snapshot.currentHint,
        "isNew": bool(ws_created_new_session if is_new_hint is None else is_new_hint),
        "connectionCount": connection_count,
    }
