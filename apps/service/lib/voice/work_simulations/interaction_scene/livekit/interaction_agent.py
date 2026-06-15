"""LiveKit Agents pipeline implementation for interaction scenes."""

from __future__ import annotations

import datetime as dt
from loguru import logger
from typing import AsyncIterable

from livekit import rtc
from livekit.agents import (
    Agent,
    ModelSettings,
    RunContext,
    StopResponse,
    ToolError,
    function_tool,
    get_job_context,
    stt,
)

from ..domain.chat_history import (
    build_agent_instructions,
    build_authoritative_turn_context,
    build_chat_context,
)
from .tools import (
    get_interaction_context,
    get_objectives_status,
    mark_objective_status,
    request_end_interaction,
)
from ..services.turn_persistence import (
    emit_agent_turn_response,
    finalize_session_after_agent_turn,
    persist_turn_audio_artifact,
    persist_user_turn_and_emit,
)
from ..domain.objectives import maybe_emit_budget_warning
from .userdata import InteractionAgentUserdata

def _chat_context_message_count(chat_ctx: object) -> int:
    for attr in ("messages", "items"):
        value = getattr(chat_ctx, attr, None)
        if isinstance(value, list):
            return len(value)
    return 0


class InteractionSceneAgent(Agent):
    def __init__(self, *, userdata: InteractionAgentUserdata, turns: list[object]) -> None:
        instructions = build_agent_instructions(
            scene_content=userdata.scene_content,
            objective_state=userdata.objective_state,
            resume_state=userdata.resume_state,
        )
        chat_ctx = build_chat_context(
            turns=turns,
            scene_content=userdata.scene_content,
            objective_state=userdata.objective_state,
            resume_state=userdata.resume_state,
        )
        super().__init__(
            instructions=instructions,
            chat_ctx=chat_ctx,
        )
        self.userdata = userdata
        logger.info(
            "Interaction agent initialized (session_id={}, interaction_id={}, bootstrap_required={}, instruction_chars={}, chat_messages={}, turn_count={}, objective_count={}, resume_state_version={})",
            userdata.session_id,
            userdata.interaction_id,
            userdata.bootstrap_required,
            len(instructions),
            _chat_context_message_count(chat_ctx),
            len(turns),
            len(userdata.scene_content.objectives),
            getattr(userdata.resume_state, "version", None),
        )

    async def on_enter(self) -> None:
        logger.info(
            "Interaction agent entering session (session_id={}, interaction_id={}, bootstrap_required={}, voice_id={}, voice_model_id={})",
            self.userdata.session_id,
            self.userdata.interaction_id,
            self.userdata.bootstrap_required,
            self.userdata.scene_content.voiceId,
            self.userdata.scene_content.voiceModelId,
        )
        tts = self.tts
        if tts is not None and hasattr(tts, "update_options"):
            try:
                kwargs = {}
                if self.userdata.scene_content.voiceId:
                    kwargs["voice_id"] = self.userdata.scene_content.voiceId
                if self.userdata.scene_content.voiceModelId:
                    kwargs["model"] = self.userdata.scene_content.voiceModelId
                if kwargs:
                    tts.update_options(**kwargs)
            except Exception:
                logger.debug("Unable to apply scene-specific TTS options", exc_info=True)

        if self.userdata.bootstrap_required:
            self.userdata.pending_agent_turn_sequence = 0
            logger.info(
                "Interaction agent generating bootstrap opening (session_id={}, interaction_id={})",
                self.userdata.session_id,
                self.userdata.interaction_id,
            )
            self.session.generate_reply(
                instructions=(
                    "Start with a warm, friendly spoken opening suitable for a young learner. "
                    "Briefly frame this as a live spoken practice exchange, mention the main concern, "
                    "and ask the first focused question tied to the earliest unfinished objective. "
                    "Keep it simple, encouraging, and age-appropriate. "
                    "Do not label your line with role headers or prefixes."
                ),
                allow_interruptions=False,
            )

    async def on_user_turn_completed(self, turn_ctx, new_message) -> None:
        transcript = (new_message.text_content or "").strip()
        if not transcript:
            logger.debug(
                "Interaction agent received empty user turn transcript (session_id={})",
                self.userdata.session_id,
            )
            raise StopResponse()

        if self.userdata.current_turn_sequence >= self.userdata.scene_content.maxTurns:
            logger.info(
                "Interaction user turn exceeded configured budget (session_id={}, current_turn_sequence={}, max_turns={})",
                self.userdata.session_id,
                self.userdata.current_turn_sequence,
                self.userdata.scene_content.maxTurns,
            )
            await maybe_emit_budget_warning(
                session_id=self.userdata.session_id,
                scene_id=self.userdata.scene_id,
                user_id=self.userdata.user_id,
                turns_taken=self.userdata.current_turn_sequence,
                max_turns=self.userdata.scene_content.maxTurns,
                started_at=self.userdata.session_started_at,
                max_duration_sec=self.userdata.scene_content.maxDurationSec,
            )
            self.userdata.pending_completion = (
                self.userdata.pending_completion
                or {
                    "reason": "turn_budget_exhausted",
                    "summary": (
                        "The conversation closed automatically after reaching the "
                        f"maximum of {self.userdata.scene_content.maxTurns} learner turns."
                    ),
                }
            )
            self.userdata.session_status = "completed"
            self.session.shutdown(drain=False)
            raise StopResponse()

        next_sequence = self.userdata.current_turn_sequence + 1
        self.userdata.current_turn_sequence = next_sequence
        self.userdata.pending_agent_turn_sequence = next_sequence
        self.userdata.pending_agent_turn_id = None
        self.userdata.pending_agent_transcript = None
        self.userdata.pending_agent_voice_id = None
        self.userdata.pending_agent_response_emitted = False
        logger.info(
            "Interaction user turn completed (session_id={}, turn_sequence={}, transcript_chars={}, confidence={})",
            self.userdata.session_id,
            next_sequence,
            len(transcript),
            getattr(new_message, "transcript_confidence", None),
        )

        confidence = getattr(new_message, "transcript_confidence", None)
        user_turn = await persist_user_turn_and_emit(
            session_id=self.userdata.session_id,
            scene_id=self.userdata.scene_id,
            user_id=self.userdata.user_id,
            sequence=next_sequence,
            transcript=transcript,
            confidence=confidence,
        )
        self.userdata.last_user_turn_id = user_turn.id

        await maybe_emit_budget_warning(
            session_id=self.userdata.session_id,
            scene_id=self.userdata.scene_id,
            user_id=self.userdata.user_id,
            turns_taken=next_sequence,
            max_turns=self.userdata.scene_content.maxTurns,
            started_at=self.userdata.session_started_at,
            max_duration_sec=self.userdata.scene_content.maxDurationSec,
        )

        completed_audio = self.userdata.user_audio_capture.pop_completed()
        if completed_audio is None:
            # Fallback for missed speaking-end transitions: finalize at turn commit.
            self.userdata.user_audio_capture.finalize()
            completed_audio = self.userdata.user_audio_capture.pop_completed()
        if completed_audio is not None:
            try:
                await persist_turn_audio_artifact(
                    session_id=self.userdata.session_id,
                    scene_id=self.userdata.scene_id,
                    user_id=self.userdata.user_id,
                    turn_id=user_turn.id,
                    turn_sequence=next_sequence,
                    speaker="user",
                    audio_bytes=completed_audio.payload,
                    mime_type=completed_audio.mime_type,
                )
            except Exception:
                logger.exception(
                    "Failed to persist user audio artifact (session_id={}, turn={})",
                    self.userdata.session_id,
                    next_sequence,
                )

        objective_entries = await get_objectives_status(self.userdata)
        objective_state = {
            str(entry["id"]): str(entry["status"] or "pending")
            for entry in objective_entries
            if entry.get("id")
        }
        self.userdata.objective_state = objective_state
        all_objectives_completed = bool(objective_entries) and all(
            str(entry.get("status") or "pending") == "completed"
            for entry in objective_entries
        )
        remaining_turns = max(
            self.userdata.scene_content.maxTurns - next_sequence,
            0,
        )
        turn_ctx.add_message(
            role="system",
            content=build_authoritative_turn_context(
                scene_content=self.userdata.scene_content,
                objective_state=self.userdata.objective_state,
                resume_state=self.userdata.resume_state,
                remaining_turns=remaining_turns,
            ),
        )
        if all_objectives_completed and self.userdata.pending_completion is None:
            await request_end_interaction(
                self.userdata,
                reason="objectives_completed",
                summary="All interaction objectives were completed.",
            )
            turn_ctx.add_message(
                role="system",
                content=(
                    "All objectives are complete. Give a short natural closing line, "
                    "thank the learner, and do not ask another question."
                ),
            )
        if remaining_turns <= 0:
            self.userdata.pending_completion = self.userdata.pending_completion or {
                "reason": "turn_budget_exhausted",
                "summary": (
                    "The conversation closed automatically after reaching the "
                    f"maximum of {self.userdata.scene_content.maxTurns} learner turns."
                ),
            }
            turn_ctx.add_message(
                role="system",
                content=(
                    "This is the final allowed learner turn. Give a short closing reply, "
                    "keep it spoken-friendly, and close the interaction cleanly. "
                    "Do not ask another question."
                ),
            )

    def stt_node(
        self, audio: AsyncIterable[rtc.AudioFrame], model_settings: ModelSettings
    ) -> AsyncIterable[stt.SpeechEvent | str]:
        async def _wrapped() -> AsyncIterable[stt.SpeechEvent | str]:
            async def _tee_audio() -> AsyncIterable[rtc.AudioFrame]:
                async for frame in audio:
                    if self.userdata.user_audio_capture.state.active_turn is not None:
                        try:
                            self.userdata.user_audio_capture.append_pcm_frame(
                                bytes(frame.data),
                                sample_rate=int(frame.sample_rate),
                                num_channels=int(frame.num_channels),
                            )
                        except Exception:
                            logger.debug(
                                "Failed to capture user PCM frame",
                                exc_info=True,
                            )
                    yield frame

            async for event in Agent.default.stt_node(self, _tee_audio(), model_settings):
                yield event

        return _wrapped()

    def tts_node(
        self, text: AsyncIterable[str], model_settings: ModelSettings
    ) -> AsyncIterable[rtc.AudioFrame]:
        async def _wrapped() -> AsyncIterable[rtc.AudioFrame]:
            self.userdata.agent_audio_capture.begin(mime_type="audio/wav")
            emitted_frontend_response = False
            async for frame in Agent.default.tts_node(self, text, model_settings):
                try:
                    self.userdata.agent_audio_capture.append_pcm_frame(
                        bytes(frame.data),
                        sample_rate=int(frame.sample_rate),
                        num_channels=int(frame.num_channels),
                    )
                except Exception:
                    logger.debug("Failed to capture agent PCM frame", exc_info=True)
                if not emitted_frontend_response:
                    await self.emit_pending_agent_response()
                    emitted_frontend_response = True
                yield frame
            self.userdata.agent_audio_capture.finalize()
            await self.flush_agent_outputs_if_ready(allow_text_only_fallback=True)

        return _wrapped()

    async def emit_pending_agent_response(self, *, audio_url: str | None = None) -> None:
        already_emitted = self.userdata.pending_agent_response_emitted
        if (
            (audio_url is None and already_emitted)
            or not self.userdata.pending_agent_turn_id
            or self.userdata.pending_agent_turn_sequence is None
            or not self.userdata.pending_agent_transcript
        ):
            return

        await emit_agent_turn_response(
            session_id=self.userdata.session_id,
            scene_id=self.userdata.scene_id,
            user_id=self.userdata.user_id,
            turn_id=self.userdata.pending_agent_turn_id,
            transcript=self.userdata.pending_agent_transcript,
            voice_id=self.userdata.pending_agent_voice_id,
            turn_sequence=self.userdata.pending_agent_turn_sequence,
            timestamp_ms=int(dt.datetime.now(dt.timezone.utc).timestamp() * 1000),
            audio_url=audio_url,
        )
        self.userdata.pending_agent_response_emitted = True

    async def flush_agent_outputs_if_ready(
        self, *, allow_text_only_fallback: bool = False
    ) -> None:
        audio_persisted = False
        had_completed_audio = False
        if self.userdata.pending_agent_turn_id:
            completed_audio = self.userdata.agent_audio_capture.pop_completed()
            if completed_audio is not None:
                had_completed_audio = True
                try:
                    audio_url = await persist_turn_audio_artifact(
                        session_id=self.userdata.session_id,
                        scene_id=self.userdata.scene_id,
                        user_id=self.userdata.user_id,
                        turn_id=self.userdata.pending_agent_turn_id,
                        turn_sequence=self.userdata.pending_agent_turn_sequence
                        or self.userdata.current_turn_sequence,
                        speaker="agent",
                        audio_bytes=completed_audio.payload,
                        mime_type=completed_audio.mime_type,
                        voice_id=self.userdata.scene_content.voiceId,
                    )
                    await self.emit_pending_agent_response(audio_url=audio_url)
                    audio_persisted = True
                except Exception:
                    logger.exception(
                        "Failed to persist agent audio artifact (session_id={}, turn={})",
                        self.userdata.session_id,
                        self.userdata.pending_agent_turn_sequence,
                    )
            elif allow_text_only_fallback:
                await self.emit_pending_agent_response()

        if (
            (audio_persisted or not had_completed_audio)
            and self.userdata.pending_completion is not None
            and self.userdata.pending_agent_turn_id is not None
        ):
            completion = self.userdata.pending_completion
            self.userdata.pending_completion = None
            logger.info(
                "Interaction agent finalizing session after agent turn (session_id={}, turn_sequence={}, reason={})",
                self.userdata.session_id,
                self.userdata.pending_agent_turn_sequence,
                completion.get("reason"),
            )
            try:
                await finalize_session_after_agent_turn(
                    session_id=self.userdata.session_id,
                    scene_id=self.userdata.scene_id,
                    user_id=self.userdata.user_id,
                    agent_turn_id=self.userdata.pending_agent_turn_id,
                    completion_reason=str(completion.get("reason") or "completed"),
                    completion_summary=(
                        str(completion.get("summary"))
                        if completion.get("summary") is not None
                        else None
                    ),
                )
            finally:
                self.userdata.session_status = "completed"
                self.session.shutdown(drain=False)
                try:
                    await get_job_context().delete_room(self.userdata.room_name)
                except Exception:
                    logger.debug("Unable to delete LiveKit room on completion", exc_info=True)

    @function_tool(name="get_objectives_status")
    async def tool_get_objectives_status(
        self,
        ctx: RunContext[InteractionAgentUserdata],
    ) -> list[dict[str, str | int | None]]:
        """Return the canonical interaction objectives and their statuses."""
        return await get_objectives_status(ctx.userdata)

    @function_tool(name="get_interaction_context")
    async def tool_get_interaction_context(
        self,
        section: str,
        ctx: RunContext[InteractionAgentUserdata],
    ) -> dict[str, object]:
        """Fetch authoritative interaction context for the requested section.

        Args:
            section: One of description, briefing, rubric, resume_state, or history.
        """
        allowed = {"description", "briefing", "rubric", "resume_state", "history"}
        if section not in allowed:
            raise ToolError(f"Unsupported interaction context section: {section}")
        return await get_interaction_context(
            ctx.userdata,
            section=section,  # type: ignore[arg-type]
        )

    @function_tool(name="mark_objective_status")
    async def tool_mark_objective_status(
        self,
        objective_id: str,
        status: str,
        evidence: str,
        ctx: RunContext[InteractionAgentUserdata],
    ) -> dict[str, object]:
        """Mark an objective pending, in progress, or completed.

        Args:
            objective_id: Canonical objective id.
            status: pending, in_progress, or completed.
            evidence: Short learner evidence that justifies the change.
        """
        ctx.disallow_interruptions()
        try:
            return await mark_objective_status(
                ctx.userdata,
                objective_id=objective_id,
                status=status,  # type: ignore[arg-type]
                evidence=evidence,
            )
        except ValueError as exc:
            raise ToolError(str(exc)) from exc

    @function_tool(name="end_interaction")
    async def tool_end_interaction(
        self,
        reason: str,
        summary: str | None,
        ctx: RunContext[InteractionAgentUserdata],
    ) -> dict[str, object]:
        """Gracefully end the interaction after the current short final reply.

        Args:
            reason: Short completion reason, for example completed or learner_requested_end.
            summary: Concise completion summary for the saved session state.
        """
        ctx.disallow_interruptions()
        if not reason.strip():
            raise ToolError("A completion reason is required.")
        return await request_end_interaction(
            ctx.userdata,
            reason=reason,
            summary=summary,
        )
