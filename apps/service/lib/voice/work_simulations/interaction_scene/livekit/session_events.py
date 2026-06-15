"""Session event bridge from LiveKit Agents to interaction-scene contracts."""

from __future__ import annotations

import asyncio
from loguru import logger
from typing import Any

from livekit.agents import ChatMessage

from ..domain.resume_state import derive_resume_state
from ..services.turn_persistence import (
    emit_agent_state_event,
    emit_user_state_event,
    load_session_bootstrap,
    persist_agent_turn_and_emit,
    persist_resume_state_for_session,
    spawn_hint_generation,
)

def _spawn_background_task(name: str, coro: Any) -> None:
    task = asyncio.create_task(coro, name=name)

    def _on_done(done_task: asyncio.Task[Any]) -> None:
        try:
            done_task.result()
        except Exception:
            logger.exception("Background task failed: {}", name)

    task.add_done_callback(_on_done)


def attach_session_event_bridge(*, session, agent, userdata, closed_event: asyncio.Event) -> None:
    logger.debug(
        "Attached interaction session event bridge (session_id={}, scene_id={}, user_id={})",
        userdata.session_id,
        userdata.scene_id,
        userdata.user_id,
    )
    livekit_to_frontend_agent_state = {
        "initializing": "initializing",
        "ready": "idle",
        "idle": "idle",
        "listening": "listening",
        "thinking": "thinking",
        "speaking": "speaking",
    }

    @session.on("agent_state_changed")
    def _on_agent_state_changed(ev) -> None:
        turn_sequence = (
            userdata.pending_agent_turn_sequence
            if userdata.pending_agent_turn_sequence is not None
            else userdata.current_turn_sequence
        )
        logger.debug(
            "Interaction agent state changed (session_id={}, scene_id={}, old_state={}, new_state={}, turn_sequence={})",
            userdata.session_id,
            userdata.scene_id,
            getattr(ev, "old_state", None),
            getattr(ev, "new_state", None),
            turn_sequence,
        )
        _spawn_background_task(
            name=f"interaction_scene_agent_state:{userdata.session_id}:{turn_sequence}",
            coro=emit_agent_state_event(
                session_id=userdata.session_id,
                scene_id=userdata.scene_id,
                user_id=userdata.user_id,
                state=livekit_to_frontend_agent_state.get(ev.new_state, "idle"),
                turn_sequence=turn_sequence,
            ),
        )

    @session.on("user_state_changed")
    def _on_user_state_changed(ev) -> None:
        mapped_state = "speaking" if getattr(ev, "new_state", None) == "speaking" else "listening"
        logger.debug(
            "Interaction user state changed (session_id={}, scene_id={}, old_state={}, new_state={}, mapped_state={})",
            userdata.session_id,
            userdata.scene_id,
            getattr(ev, "old_state", None),
            getattr(ev, "new_state", None),
            mapped_state,
        )
        _spawn_background_task(
            name=f"interaction_scene_user_state:{userdata.session_id}",
            coro=emit_user_state_event(
                session_id=userdata.session_id,
                scene_id=userdata.scene_id,
                user_id=userdata.user_id,
                state=mapped_state,
            ),
        )
        if ev.new_state == "speaking":
            if userdata.user_audio_capture.state.active_turn is None:
                userdata.user_audio_capture.begin()
            return
        if ev.old_state == "speaking" and ev.new_state != "speaking":
            userdata.user_audio_capture.finalize()

    @session.on("conversation_item_added")
    def _on_conversation_item_added(ev) -> None:
        item = ev.item
        if not isinstance(item, ChatMessage) or item.role != "assistant":
            return
        transcript = (item.text_content or "").strip()
        if not transcript:
            return

        sequence = (
            userdata.pending_agent_turn_sequence
            if userdata.pending_agent_turn_sequence is not None
            else userdata.current_turn_sequence
        )
        logger.debug(
            "Interaction assistant conversation item added (session_id={}, scene_id={}, turn_sequence={}, transcript_chars={})",
            userdata.session_id,
            userdata.scene_id,
            sequence,
            len(transcript),
        )

        async def _persist_assistant_turn() -> None:
            turn = await persist_agent_turn_and_emit(
                session_id=userdata.session_id,
                scene_id=userdata.scene_id,
                user_id=userdata.user_id,
                sequence=sequence,
                transcript=transcript,
                voice_id=userdata.scene_content.voiceId,
                completion_pending=userdata.pending_completion is not None,
                emit_frontend=False,
            )
            userdata.pending_agent_turn_id = turn.id
            userdata.last_agent_turn_id = turn.id
            userdata.pending_agent_transcript = transcript
            userdata.pending_agent_voice_id = userdata.scene_content.voiceId
            userdata.pending_agent_response_emitted = False
            from app.database import AsyncSessionLocal

            async with AsyncSessionLocal() as db:
                bundle = await load_session_bootstrap(
                    db=db,
                    session_id=userdata.session_id,
                    user_id=userdata.user_id,
                )
            if bundle is not None:
                userdata.objective_state = bundle.objective_state
                userdata.resume_state = derive_resume_state(
                    scene_content=bundle.scene_content,
                    objective_state=bundle.objective_state,
                    turns=bundle.turns,
                )
                await persist_resume_state_for_session(
                    session_id=userdata.session_id,
                    user_id=userdata.user_id,
                    resume_state=userdata.resume_state,
                )
            if userdata.pending_completion is None:
                spawn_hint_generation(
                    session_id=userdata.session_id,
                    scene_id=userdata.scene_id,
                    user_id=userdata.user_id,
                    agent_turn_sequence=sequence,
                )
            await agent.flush_agent_outputs_if_ready()

        _spawn_background_task(
            name=f"interaction_scene_agent_turn:{userdata.session_id}:{sequence}",
            coro=_persist_assistant_turn(),
        )

    @session.on("error")
    def _on_error(ev) -> None:
        logger.error(
            "Interaction session emitted an error (session_id={}, scene_id={}, error={})",
            userdata.session_id,
            userdata.scene_id,
            getattr(ev, "error", None),
        )

    @session.on("close")
    def _on_close(_ev) -> None:
        if userdata.user_audio_capture.state.active_turn is not None:
            userdata.user_audio_capture.finalize()
        if userdata.agent_audio_capture.state.active_turn is not None:
            userdata.agent_audio_capture.finalize()
        _spawn_background_task(
            name=f"interaction_scene_close_flush:{userdata.session_id}",
            coro=agent.flush_agent_outputs_if_ready(allow_text_only_fallback=True),
        )
        logger.info(
            "Interaction LiveKit close event received (session_id={}, scene_id={}, user_id={})",
            userdata.session_id,
            userdata.scene_id,
            userdata.user_id,
        )
        closed_event.set()
