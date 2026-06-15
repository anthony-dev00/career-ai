"""Deterministic DB and Redis side effects for the LiveKit interaction agent."""

from __future__ import annotations

import asyncio
import datetime as dt
from loguru import logger
from dataclasses import dataclass
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.database import AsyncSessionLocal

from ..bus.packet_names import PacketType
from ..bus.publisher import publish_frontend_domain_event
from ..constants import LIVEKIT_PACKET_SOURCE
from ..domain.hints import generate_hint_payload, mark_hint_emitted
from ..domain.objectives import normalize_objective_state
from ..domain.resume_state import InteractionResumeState, derive_resume_state, parse_resume_state
from ..domain.scene_loader import load_interaction_scene_content
from ..persistence.session_repo import (
    get_interaction_by_id,
    get_session_owned,
    list_turns_for_session,
    list_turns_for_interaction_user,
    update_session_resume_state,
)
from ..persistence.turn_repo import (
    create_agent_turn,
    create_user_turn,
    get_turn_by_session_speaker_sequence,
    update_turn_audio_artifact,
)
from .audio_artifacts import upload_turn_audio
from ..redis.runtime_store import get_session_runtime, put_session_runtime
from ..types.session_models import InteractionSceneContent
from .scoring_bridge import PersistedTurnAudio, enqueue_transcript_scoring, enqueue_turn_audio_scoring
from ..domain.finalization import (
    emit_session_complete_event,
    finalize_session_completion_in_db,
)

@dataclass(slots=True)
class SessionBootstrapBundle:
    session_row: Any
    scene_content: InteractionSceneContent
    turns: list[Any]
    objective_state: dict[str, str]
    resume_state: InteractionResumeState | None
    current_turn_sequence: int
    bootstrap_required: bool


def _spawn_background_task(name: str, coro: Any) -> None:
    task = asyncio.create_task(coro, name=name)

    def _on_done(done_task: asyncio.Task[Any]) -> None:
        try:
            done_task.result()
        except Exception:
            logger.exception("Background task failed: {}", name)

    task.add_done_callback(_on_done)


async def load_session_bootstrap(
    *,
    db: AsyncSession,
    session_id: str,
    user_id: str,
) -> SessionBootstrapBundle:
    session_row = await get_session_owned(db, session_id=session_id, user_id=user_id)
    if session_row is None:
        raise ValueError(f"Interaction session not found: {session_id}")

    interaction_row = await get_interaction_by_id(db, session_row.interaction_id)
    if interaction_row is None:
        raise ValueError(f"Interaction record missing for session: {session_id}")

    scene_content = await load_interaction_scene_content(
        db, scene_id=interaction_row.scene_id
    )
    turns = await list_turns_for_interaction_user(
        db,
        interaction_id=session_row.interaction_id,
        user_id=user_id,
    )
    objective_state = normalize_objective_state(
        [objective.model_dump(mode="json") for objective in scene_content.objectives],
        session_row.objective_state,
    )
    resume_state = parse_resume_state(session_row.resume_state_json)
    if resume_state is None:
        resume_state = derive_resume_state(
            scene_content=scene_content,
            objective_state=objective_state,
            turns=turns,
        )
    current_turn_sequence = sum(
        1
        for turn in turns
        if (getattr(turn, "speaker", "") or "").lower() != "agent"
    )
    bootstrap_required = not any(
        (getattr(turn, "speaker", "") or "").lower() == "agent" for turn in turns
    )
    logger.debug(
        "Loaded interaction session bootstrap (session_id={}, scene_id={}, interaction_id={}, turn_count={}, user_turn_count={}, agent_turn_count={}, objective_count={}, resume_state_version={}, bootstrap_required={})",
        session_id,
        interaction_row.scene_id,
        session_row.interaction_id,
        len(turns),
        sum(
            1
            for turn in turns
            if (getattr(turn, "speaker", "") or "").lower() != "agent"
        ),
        sum(
            1
            for turn in turns
            if (getattr(turn, "speaker", "") or "").lower() == "agent"
        ),
        len(scene_content.objectives),
        getattr(resume_state, "version", None),
        bootstrap_required,
    )
    return SessionBootstrapBundle(
        session_row=session_row,
        scene_content=scene_content,
        turns=turns,
        objective_state=objective_state,
        resume_state=resume_state,
        current_turn_sequence=current_turn_sequence,
        bootstrap_required=bootstrap_required,
    )


async def persist_user_turn_and_emit(
    *,
    session_id: str,
    scene_id: str,
    user_id: str,
    sequence: int,
    transcript: str,
    confidence: float | None,
) -> Any:
    async with AsyncSessionLocal() as db:
        turn = await create_user_turn(
            db,
            session_id=session_id,
            sequence=sequence,
            transcript=transcript,
            confidence=confidence,
        )
        session_row = await get_session_owned(db, session_id=session_id, user_id=user_id)
        if session_row is not None:
            session_row.updated_at = dt.datetime.now(dt.timezone.utc)
        await db.commit()

    await publish_frontend_domain_event(
        packet_type=PacketType.TURN_USER_PERSISTED,
        source=LIVEKIT_PACKET_SOURCE,
        session_id=session_id,
        scene_id=scene_id,
        user_id=user_id,
        event={
            "type": "user_transcript",
            "turnId": turn.id,
            "text": transcript,
            "confidence": confidence,
            "turnSequence": sequence,
            "timestamp": int(
                (turn.created_at or dt.datetime.now(dt.timezone.utc)).timestamp() * 1000
            ),
            "audioUrl": turn.audio_url,
            "isFinal": True,
        },
    )

    runtime = await get_session_runtime(session_id)
    await put_session_runtime(
        session_id,
        {
            **runtime,
            "turns_taken": sequence,
            "current_hint": None,
        },
    )
    await enqueue_transcript_scoring(
        scene_id=scene_id,
        session_id=session_id,
        user_id=user_id,
        turn_id=turn.id,
        transcript=transcript,
        reason="incremental",
    )
    return turn


async def persist_agent_turn_and_emit(
    *,
    session_id: str,
    scene_id: str,
    user_id: str,
    sequence: int,
    transcript: str,
    voice_id: str | None,
    completion_pending: bool,
    emit_frontend: bool = True,
    audio_url: str | None = None,
) -> Any:
    async with AsyncSessionLocal() as db:
        turn = await get_turn_by_session_speaker_sequence(
            db,
            session_id=session_id,
            speaker="agent",
            sequence=sequence,
        )
        if turn is None:
            turn = await create_agent_turn(
                db,
                session_id=session_id,
                sequence=sequence,
                transcript=transcript,
                audio_url=audio_url,
                voice_id=voice_id,
                evaluation_status="completed" if completion_pending else None,
            )
        else:
            current_transcript = (getattr(turn, "transcript", None) or "").strip()
            incoming_transcript = (transcript or "").strip()
            if incoming_transcript and (
                not current_transcript
                or len(incoming_transcript) > len(current_transcript)
            ):
                turn.transcript = transcript
            if audio_url:
                turn.audio_url = audio_url
            if voice_id:
                turn.voice_id = voice_id
            if completion_pending:
                turn.evaluation_status = "completed"
            turn.updated_at = dt.datetime.now(dt.timezone.utc)
        session_row = await get_session_owned(db, session_id=session_id, user_id=user_id)
        if session_row is not None:
            session_row.updated_at = dt.datetime.now(dt.timezone.utc)
        await db.commit()

    if emit_frontend:
        await emit_agent_turn_response(
            session_id=session_id,
            scene_id=scene_id,
            user_id=user_id,
            turn_id=turn.id,
            transcript=transcript,
            voice_id=voice_id,
            turn_sequence=sequence,
            timestamp_ms=int(
                (turn.created_at or dt.datetime.now(dt.timezone.utc)).timestamp() * 1000
            ),
            audio_url=audio_url,
        )
    return turn


async def emit_user_turn_response(
    *,
    session_id: str,
    scene_id: str,
    user_id: str,
    turn_id: str,
    transcript: str,
    confidence: float | None,
    turn_sequence: int,
    timestamp_ms: int,
    audio_url: str | None = None,
) -> None:
    await publish_frontend_domain_event(
        packet_type=PacketType.TURN_USER_PERSISTED,
        source=LIVEKIT_PACKET_SOURCE,
        session_id=session_id,
        scene_id=scene_id,
        user_id=user_id,
        event={
            "type": "user_transcript",
            "turnId": turn_id,
            "text": transcript,
            "confidence": confidence,
            "turnSequence": turn_sequence,
            "timestamp": timestamp_ms,
            "audioUrl": audio_url,
            "isFinal": True,
        },
    )


async def emit_agent_turn_response(
    *,
    session_id: str,
    scene_id: str,
    user_id: str,
    turn_id: str,
    transcript: str,
    voice_id: str | None,
    turn_sequence: int,
    timestamp_ms: int,
    audio_url: str | None = None,
) -> None:
    await publish_frontend_domain_event(
        packet_type=PacketType.TURN_AGENT_PERSISTED,
        source=LIVEKIT_PACKET_SOURCE,
        session_id=session_id,
        scene_id=scene_id,
        user_id=user_id,
        event={
            "type": "agent_response",
            "turnId": turn_id,
            "text": transcript,
            "voiceId": voice_id,
            "turnSequence": turn_sequence,
            "timestamp": timestamp_ms,
            "audioUrl": audio_url,
        },
    )


async def emit_agent_state_event(
    *,
    session_id: str,
    scene_id: str,
    user_id: str,
    state: str,
    turn_sequence: int,
) -> None:
    await publish_frontend_domain_event(
        packet_type=PacketType.LIVEKIT_AGENT_STATE_CHANGED,
        source=LIVEKIT_PACKET_SOURCE,
        session_id=session_id,
        scene_id=scene_id,
        user_id=user_id,
        event={
            "type": "agent_state",
            "state": state,
            "turnSequence": turn_sequence,
            "timestamp": int(dt.datetime.now(dt.timezone.utc).timestamp() * 1000),
        },
    )


async def emit_user_state_event(
    *,
    session_id: str,
    scene_id: str,
    user_id: str,
    state: str,
) -> None:
    await publish_frontend_domain_event(
        packet_type=PacketType.LIVEKIT_USER_STATE_CHANGED,
        source=LIVEKIT_PACKET_SOURCE,
        session_id=session_id,
        scene_id=scene_id,
        user_id=user_id,
        event={
            "type": "user_state",
            "state": state,
            "timestamp": int(dt.datetime.now(dt.timezone.utc).timestamp() * 1000),
        },
    )


async def persist_turn_audio_artifact(
    *,
    session_id: str,
    scene_id: str,
    user_id: str,
    turn_id: str,
    turn_sequence: int,
    speaker: str,
    audio_bytes: bytes,
    mime_type: str,
    voice_id: str | None = None,
) -> str:
    uploaded = await upload_turn_audio(
        session_id=session_id,
        speaker=speaker,
        sequence=turn_sequence,
        data=audio_bytes,
        content_type=mime_type,
        extension="wav" if "wav" in mime_type else None,
    )

    async with AsyncSessionLocal() as db:
        updated_turn = await update_turn_audio_artifact(
            db,
            turn_id=turn_id,
            audio_url=uploaded.audio_url,
            voice_id=voice_id,
        )
        await db.commit()

    if updated_turn is not None and (updated_turn.speaker or "").lower() == "agent":
        await emit_agent_turn_response(
            session_id=session_id,
            scene_id=scene_id,
            user_id=user_id,
            turn_id=updated_turn.id,
            transcript=(updated_turn.transcript or "").strip(),
            voice_id=updated_turn.voice_id or voice_id,
            turn_sequence=int(updated_turn.sequence or turn_sequence),
            timestamp_ms=int(
                (
                    getattr(updated_turn, "created_at", None) or dt.datetime.now(dt.timezone.utc)
                ).timestamp()
                * 1000
            ),
            audio_url=uploaded.audio_url,
        )
    elif updated_turn is not None and (updated_turn.speaker or "").lower() == "user":
        await emit_user_turn_response(
            session_id=session_id,
            scene_id=scene_id,
            user_id=user_id,
            turn_id=updated_turn.id,
            transcript=(updated_turn.transcript or "").strip(),
            confidence=getattr(updated_turn, "confidence", None),
            turn_sequence=int(updated_turn.sequence or turn_sequence),
            timestamp_ms=int(
                (
                    getattr(updated_turn, "created_at", None) or dt.datetime.now(dt.timezone.utc)
                ).timestamp()
                * 1000
            ),
            audio_url=uploaded.audio_url,
        )

    effective_speaker = (
        (updated_turn.speaker if updated_turn is not None else speaker) or ""
    ).lower()
    if effective_speaker == "user":
        await enqueue_turn_audio_scoring(
            PersistedTurnAudio(
                scene_id=scene_id,
                session_id=session_id,
                conversation_id=session_id,
                turn_id=turn_id,
                turn_sequence=turn_sequence,
                speaker=effective_speaker,
                audio_url=uploaded.audio_url,
                audio_key=uploaded.file_key,
                user_id=user_id,
            )
        )

    return uploaded.audio_url


async def persist_resume_state_for_session(
    *,
    session_id: str,
    user_id: str,
    resume_state: InteractionResumeState,
) -> None:
    async with AsyncSessionLocal() as db:
        session_row = await get_session_owned(db, session_id=session_id, user_id=user_id)
        if session_row is None:
            return
        await update_session_resume_state(
            db,
            session=session_row,
            resume_state_json=resume_state.model_dump(mode="json"),
        )
        await db.commit()

    runtime = await get_session_runtime(session_id)
    await put_session_runtime(
        session_id,
        {
            **runtime,
            "resume_state_version": resume_state.version,
        },
    )


async def generate_and_emit_hint(
    *,
    session_id: str,
    scene_id: str,
    user_id: str,
    agent_turn_sequence: int,
) -> None:
    async with AsyncSessionLocal() as db:
        session_row = await get_session_owned(db, session_id=session_id, user_id=user_id)
        if session_row is None:
            return
        interaction_row = await get_interaction_by_id(db, session_row.interaction_id)
        if interaction_row is None:
            return
        scene_content = await load_interaction_scene_content(
            db, scene_id=interaction_row.scene_id
        )
        turns = await list_turns_for_session(db, session_id=session_id)
        description_context = scene_content.sceneDescriptionMarkdown or None
        from ..domain.chat_history import turns_to_hint_history

        hint_payload = await generate_hint_payload(
            session_row=session_row,
            content=scene_content,
            history_for_model=turns_to_hint_history(turns),
            agent_turn_sequence=agent_turn_sequence,
            description_context_markdown=description_context,
        )
        if not hint_payload:
            return

        await publish_frontend_domain_event(
            packet_type=PacketType.HINT_GENERATED,
            source=LIVEKIT_PACKET_SOURCE,
            session_id=session_id,
            scene_id=scene_id,
            user_id=user_id,
            event=hint_payload,
        )
        runtime = await get_session_runtime(session_id)
        await put_session_runtime(
            session_id,
            {
                **runtime,
                "current_hint": hint_payload,
            },
        )
        await mark_hint_emitted(
            db=db,
            session_id=session_id,
            sequence=agent_turn_sequence,
        )
        await db.commit()


def spawn_hint_generation(
    *,
    session_id: str,
    scene_id: str,
    user_id: str,
    agent_turn_sequence: int,
) -> None:
    _spawn_background_task(
        name=f"interaction_scene_hint:{session_id}:{agent_turn_sequence}",
        coro=generate_and_emit_hint(
            session_id=session_id,
            scene_id=scene_id,
            user_id=user_id,
            agent_turn_sequence=agent_turn_sequence,
        ),
    )


async def finalize_session_after_agent_turn(
    *,
    session_id: str,
    scene_id: str,
    user_id: str,
    agent_turn_id: str,
    completion_reason: str,
    completion_summary: str | None,
) -> dict[str, Any]:
    async with AsyncSessionLocal() as db:
        session_row = await get_session_owned(db, session_id=session_id, user_id=user_id)
        if session_row is None:
            raise ValueError(f"Interaction session not found: {session_id}")
        turns = await list_turns_for_session(db, session_id=session_id)
        agent_turn_row = next((turn for turn in turns if turn.id == agent_turn_id), None)
        if agent_turn_row is None:
            raise ValueError(f"Agent turn not found for completion: {agent_turn_id}")

        completion_event = await finalize_session_completion_in_db(
            db=db,
            session_row=session_row,
            interaction_id=session_row.interaction_id,
            scene_id=scene_id,
            user_id=user_id,
            agent_turn_row=agent_turn_row,
            completion={
                "reason": completion_reason,
                "summary": completion_summary or "Interaction completed.",
                "score": None,
                "rubric": [],
            },
        )
        await db.commit()

    await emit_session_complete_event(
        session_id=session_id,
        scene_id=scene_id,
        user_id=user_id,
        completion_event=completion_event,
    )

    runtime = await get_session_runtime(session_id)
    await put_session_runtime(
        session_id,
        {
            **runtime,
            "status": "completed",
            "end_requested": True,
            "ended_reason": completion_reason,
            "current_hint": None,
        },
    )
    return completion_event
