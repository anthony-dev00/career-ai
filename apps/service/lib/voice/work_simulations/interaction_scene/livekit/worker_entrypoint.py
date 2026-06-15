"""LiveKit Agents worker entrypoint for interaction-scene voice sessions."""

from __future__ import annotations

import asyncio
import os
import sys
import time
from pathlib import Path

import dotenv

# Load env BEFORE init_tracing/init_sentry below so OTEL_EXPORTER_OTLP_ENDPOINT
# and SENTRY_DSN are populated when those readers fire. The .env load order
# (file → process env) is preserved by python-dotenv's default behavior:
# explicit os.environ values win, so Dokploy/Infisical injection still wins
# over committed .env contents.
SERVICE_ROOT = Path(__file__).resolve().parents[5]
dotenv.load_dotenv(SERVICE_ROOT / ".env")
dotenv.load_dotenv()

# ── Observability bootstrap ──────────────────────────────────────────────
# MUST run before LiveKit / asyncpg / httpx / redis are imported so OTel
# auto-instrumentation can patch them at import time. Each init no-ops when
# its respective env var is unset (OTEL_EXPORTER_OTLP_ENDPOINT for tracing
# and metrics, SENTRY_DSN for Sentry), so dev-without-collector still works.
#
# service.name="voice" splits this worker out from `service` and
# `service-workers` in dashboards. All three share the same Postgres / Redis
# / OpenAI clients, so per-service breakdowns show whose calls dominate.
from lib.common.tracing import init_tracing  # noqa: E402

init_tracing("voice")

from lib.common.metrics import init_metrics  # noqa: E402

init_metrics("voice")

from lib.common.sentry import init_sentry  # noqa: E402

init_sentry()
# ─────────────────────────────────────────────────────────────────────────

from loguru import logger  # noqa: E402
from lib.common.logger import setup_logging  # noqa: E402
from lib.common.source_modules import (  # noqa: E402
    WORK_SIM_VOICE_DEEPGRAM_STT,
    WORK_SIM_VOICE_ELEVENLABS_TTS,
    WORK_SIM_VOICE_LIVEKIT_WEBRTC,
    WORK_SIM_VOICE_OPENAI_CHAT,
)
from lib.common.voice_costs import record_voice_session_cost  # noqa: E402

if not os.getenv("ELEVEN_API_KEY") and os.getenv("ELEVENLABS_API_KEY"):
    os.environ["ELEVEN_API_KEY"] = os.getenv("ELEVENLABS_API_KEY", "")

from app.database import AsyncSessionLocal

from ..bus.packet_names import PacketType
from ..bus.publisher import publish_session_packet
from ..constants import (
    LIVEKIT_INTERACTION_AGENT_NAME,
    LIVEKIT_PACKET_SOURCE,
)
from ..domain.resume_state import derive_resume_state
from ..redis.runtime_store import (
    clear_active_session_for_scene_user,
    get_session_runtime,
    put_session_runtime,
)
from ..services.turn_persistence import (
    load_session_bootstrap,
    persist_resume_state_for_session,
)
from .interaction_agent import InteractionSceneAgent
from .session_events import attach_session_event_bridge
from .userdata import InteractionAgentUserdata

LIVEKIT_SERVER = None
LIVEKIT_CLI = None
LIVEKIT_IMPORT_ERROR: ModuleNotFoundError | None = None
ROOM_IO_OUTPUT_MODULE = None

try:
    from livekit.agents import AgentServer as _AgentServer, AgentSession, cli as _cli_mod
    from livekit.agents import room_io
    from livekit.agents import metrics as livekit_metrics
    from livekit.agents.voice.room_io import _output as _room_io_output
    from livekit.plugins import deepgram, elevenlabs, silero

    LIVEKIT_SERVER = _AgentServer()
    LIVEKIT_CLI = _cli_mod
    ROOM_IO_OUTPUT_MODULE = _room_io_output
except ModuleNotFoundError as exc:  # pragma: no cover
    LIVEKIT_IMPORT_ERROR = exc


def _configure_logging() -> None:
    setup_logging()


def _patch_roomio_stream_only_transcription_output(output_module=None) -> bool:
    module = output_module or ROOM_IO_OUTPUT_MODULE
    if module is None:
        return False

    stream_cls = getattr(module, "_ParticipantStreamTranscriptionOutput", None)
    transcription_cls = getattr(module, "_ParticipantTranscriptionOutput", None)
    io_mod = getattr(module, "io", None)
    if stream_cls is None or transcription_cls is None or io_mod is None:
        return False

    original_init = getattr(transcription_cls, "__init__", None)
    original_set_participant = getattr(stream_cls, "set_participant", None)
    if (
        original_init is None
        or original_set_participant is None
        or getattr(original_init, "_thorne_stream_only_patch", False)
    ):
        return False

    if not getattr(original_set_participant, "_thorne_stream_only_patch", False):
        def _safe_stream_set_participant(self, participant) -> None:
            try:
                return original_set_participant(self, participant)
            except Exception as exc:
                if "cannot access local participant before connecting" not in str(exc):
                    raise

                self._participant_identity = (
                    participant.identity
                    if hasattr(participant, "identity")
                    else participant
                )
                self._track_id = None
                self.flush()
                self._reset_state()

        _safe_stream_set_participant._thorne_stream_only_patch = True  # type: ignore[attr-defined]
        stream_cls.set_participant = _safe_stream_set_participant

    def _stream_only_init(
        self,
        *,
        room,
        is_delta_stream: bool = True,
        participant=None,
        next_in_chain=None,
    ) -> None:
        io_mod.TextOutput.__init__(self, label="RoomIO", next_in_chain=next_in_chain)
        self._ParticipantTranscriptionOutput__outputs = [
            stream_cls(
                room=room,
                is_delta_stream=is_delta_stream,
                participant=participant,
            )
        ]

    _stream_only_init._thorne_stream_only_patch = True  # type: ignore[attr-defined]
    transcription_cls.__init__ = _stream_only_init
    return True


def _parse_room_name_to_session_id(room_name: str | None) -> str | None:
    if not room_name:
        return None
    prefix = "interaction_"
    if room_name.startswith(prefix):
        return room_name[len(prefix) :]
    return None


def _build_openai_llm():
    try:
        from livekit.plugins import openai
    except ModuleNotFoundError as exc:  # pragma: no cover
        raise ModuleNotFoundError(
            "livekit.plugins.openai is required. Install livekit-plugins-openai."
        ) from exc
    model = (
        os.getenv("INTERACTION_AGENT_OPENAI_MODEL")
        or os.getenv("OPENAI_MODEL")
        or "gpt-5-mini"
    )
    responses = getattr(openai, "responses", None)
    if responses is not None and hasattr(responses, "LLM"):
        return responses.LLM(model=model)
    if hasattr(openai, "LLM"):
        return openai.LLM(model=model)
    raise AttributeError(
        "Unsupported livekit.plugins.openai version: no LLM constructor found."
    )


def _build_stt():
    model = os.getenv("INTERACTION_AGENT_DEEPGRAM_MODEL", "nova-3")
    endpointing_ms = int(
        os.getenv("INTERACTION_AGENT_DEEPGRAM_ENDPOINTING_MS", "300")
    )
    if model.startswith("flux"):
        return deepgram.STTv2(
            model=model,
            eager_eot_threshold=float(
                os.getenv("INTERACTION_AGENT_DEEPGRAM_EAGER_EOT_THRESHOLD", "0.4")
            ),
            eot_timeout_ms=endpointing_ms,
        )

    return deepgram.STT(
        model=model,
        language=os.getenv("INTERACTION_AGENT_DEEPGRAM_LANGUAGE", "en-US"),
        endpointing_ms=endpointing_ms,
        interim_results=True,
        no_delay=True,
        vad_events=True,
    )


def _build_tts(*, voice_id: str | None, model_id: str | None):
    return elevenlabs.TTS(
        voice_id=voice_id
        or os.getenv("INTERACTION_AGENT_DEFAULT_VOICE_ID", "bIHbv24MWmeRgasZH58o"),
        model=model_id
        or os.getenv("INTERACTION_AGENT_DEFAULT_TTS_MODEL", "eleven_flash_v2_5"),
    )


if LIVEKIT_SERVER is not None:
    _patch_roomio_stream_only_transcription_output()

    def _prewarm(proc) -> None:
        logger.info("Prewarming Interaction LiveKit worker VAD model")
        proc.userdata["vad"] = silero.VAD.load()
        logger.info("Interaction LiveKit worker prewarm complete")


    LIVEKIT_SERVER.setup_fnc = _prewarm

    @LIVEKIT_SERVER.rtc_session(agent_name=LIVEKIT_INTERACTION_AGENT_NAME)
    async def livekit_rtc_session_entrypoint(ctx) -> None:
        # Capture the LiveKit worker's asyncio loop the first time we land
        # on it, so the OTel cost processor (running on the
        # BatchSpanProcessor exporter thread) can hand inserts back here
        # via run_coroutine_threadsafe. Idempotent — overwriting with the
        # same loop on subsequent jobs is a no-op.
        from lib.common.cost_sink import register_main_loop
        register_main_loop()

        room_name = getattr(getattr(ctx, "room", None), "name", None) or ""
        job_id = str(getattr(getattr(ctx, "job", None), "id", "") or "")
        requested_agent_name = str(
            getattr(getattr(ctx, "job", None), "agent_name", "") or ""
        ).strip()
        if not requested_agent_name:
            logger.warning(
                "Rejecting LiveKit job with empty agent_name (room={}, job_id={})",
                room_name,
                job_id,
            )
            return
        session_id = _parse_room_name_to_session_id(room_name)
        if not session_id:
            logger.error(
                "Received LiveKit job for unexpected room name (room={}, job_id={})",
                room_name,
                job_id,
            )
            raise RuntimeError(f"Cannot derive interaction session id from room: {room_name}")

        logger.info(
            "Interaction LiveKit job received (session_id={}, room={}, job_id={})",
            session_id,
            room_name,
            job_id,
        )
        runtime = await get_session_runtime(session_id)
        scene_id = str(runtime.get("scene_id") or "")
        user_id = str(runtime.get("user_id") or "")
        participant_identity = str(runtime.get("livekit_participant_identity") or "")
        logger.debug(
            "Interaction LiveKit runtime loaded for job (session_id={}, room={}, job_id={}, scene_id={}, user_id={}, runtime_status={}, livekit_dispatched={}, end_requested={}, turns_taken={}, resume_state_version={})",
            session_id,
            room_name,
            job_id,
            scene_id,
            user_id,
            runtime.get("status"),
            runtime.get("livekit_dispatched"),
            runtime.get("end_requested"),
            runtime.get("turns_taken"),
            runtime.get("resume_state_version"),
        )
        if not scene_id or not user_id:
            logger.error(
                "Missing runtime metadata for LiveKit job (session_id={}, room={}, job_id={}, runtime_keys={})",
                session_id,
                room_name,
                job_id,
                sorted(runtime.keys()),
            )
            raise RuntimeError(
                f"Missing runtime metadata for session {session_id}. Call /connect first."
            )

        ctx.log_context_fields = {
            "session_id": session_id,
            "scene_id": scene_id,
            "user_id": user_id,
            "room_name": room_name,
            "job_id": job_id,
        }
        try:
            async with AsyncSessionLocal() as db:
                bundle = await load_session_bootstrap(
                    db=db,
                    session_id=session_id,
                    user_id=user_id,
                )

            logger.info(
                "Interaction LiveKit bootstrap loaded (session_id={}, room={}, job_id={}, interaction_id={}, bootstrap_required={}, turn_count={}, current_turn_sequence={}, objective_count={}, resume_state_version={})",
                session_id,
                room_name,
                job_id,
                bundle.scene_content.interactionId,
                bundle.bootstrap_required,
                len(bundle.turns),
                bundle.current_turn_sequence,
                len(bundle.scene_content.objectives),
                getattr(bundle.resume_state, "version", None),
            )

            userdata = InteractionAgentUserdata(
                session_id=session_id,
                scene_id=scene_id,
                interaction_id=bundle.scene_content.interactionId,
                user_id=user_id,
                room_name=room_name,
                participant_identity=participant_identity,
                scene_content=bundle.scene_content,
                objective_state=bundle.objective_state,
                current_turn_sequence=bundle.current_turn_sequence,
                resume_state=bundle.resume_state,
                bootstrap_required=bundle.bootstrap_required,
                history_loaded=True,
                session_started_at=(
                    bundle.session_row.started_at or bundle.session_row.created_at
                ),
            )

            session = AgentSession[InteractionAgentUserdata](
                turn_detection="stt",
                vad=ctx.proc.userdata["vad"],
                stt=_build_stt(),
                llm=_build_openai_llm(),
                tts=_build_tts(
                    voice_id=bundle.scene_content.voiceId,
                    model_id=bundle.scene_content.voiceModelId,
                ),
                userdata=userdata,
                max_tool_steps=3,
                preemptive_generation=False,
                allow_interruptions=True,
                min_endpointing_delay=float(
                    os.getenv("INTERACTION_AGENT_MIN_ENDPOINTING_DELAY", "0.45")
                ),
                max_endpointing_delay=float(
                    os.getenv("INTERACTION_AGENT_MAX_ENDPOINTING_DELAY", "1.2")
                ),
                use_tts_aligned_transcript=True,
            )
            logger.info(
                "Interaction LiveKit AgentSession prepared (session_id={}, room={}, job_id={}, participant_identity={}, voice_id={}, voice_model_id={})",
                session_id,
                room_name,
                job_id,
                participant_identity,
                bundle.scene_content.voiceId,
                bundle.scene_content.voiceModelId,
            )

            # Voice-provider usage tracking. UsageCollector accumulates
            # per-component metrics (LLM tokens, TTS chars, STT seconds)
            # over the session; we drain it at shutdown and emit per-provider
            # `voice.session.cost_usd` so accountants can sum it with
            # `llm.request.cost_usd` for total per-user/org spend.
            usage_collector = livekit_metrics.UsageCollector()
            session_started_at_monotonic = time.monotonic()
            # `interaction_conversation_sessions.organization_id` is a real
            # nullable column as of migration 20260504000000. New sessions
            # populate it from CurrentOrganizationContext at create time
            # (see apps/service/lib/voice/.../persistence/session_repo.py).
            # Pre-migration rows are NULL — falls through to tag "unknown"
            # in the cost metric, which is acceptable pre-launch.
            tenant_id_for_voice: str | None = getattr(
                bundle.session_row, "organization_id", None
            )

            @session.on("metrics_collected")
            def _on_session_metrics_collected(ev) -> None:
                try:
                    usage_collector.collect(ev.metrics)
                except Exception:  # pragma: no cover - defensive
                    logger.exception(
                        "Failed to collect voice metrics (session_id={}, job_id={})",
                        session_id,
                        job_id,
                    )

            agent = InteractionSceneAgent(userdata=userdata, turns=bundle.turns)
            closed_event = asyncio.Event()
            attach_session_event_bridge(
                session=session,
                agent=agent,
                userdata=userdata,
                closed_event=closed_event,
            )

            async def _persist_resume_state(reason: str | None = None) -> None:
                logger.info(
                    "Persisting interaction resume state on shutdown (session_id={}, room={}, job_id={}, reason={}, session_status={})",
                    session_id,
                    room_name,
                    job_id,
                    reason or "",
                    userdata.session_status,
                )
                async with AsyncSessionLocal() as db:
                    latest = await load_session_bootstrap(
                        db=db,
                        session_id=session_id,
                        user_id=user_id,
                    )
                resolved_status = str(
                    getattr(latest.session_row, "status", userdata.session_status)
                    or userdata.session_status
                )
                userdata.session_status = resolved_status
                resume_state = derive_resume_state(
                    scene_content=latest.scene_content,
                    objective_state=latest.objective_state,
                    turns=latest.turns,
                )
                await persist_resume_state_for_session(
                    session_id=session_id,
                    user_id=user_id,
                    resume_state=resume_state,
                )
                final_runtime = await get_session_runtime(session_id)
                await put_session_runtime(
                    session_id,
                    {
                        **final_runtime,
                        "status": resolved_status,
                        "resume_state_version": resume_state.version,
                    },
                )
                if resolved_status in {"completed", "cancelled", "timeout", "failed"}:
                    await clear_active_session_for_scene_user(scene_id, user_id)
                logger.info(
                    "Persisted interaction resume state on shutdown (session_id={}, room={}, job_id={}, reason={}, session_status={}, resume_state_version={})",
                    session_id,
                    room_name,
                    job_id,
                    reason or "",
                    resolved_status,
                    resume_state.version,
                )

            ctx.add_shutdown_callback(_persist_resume_state)

            async def _emit_voice_costs(reason: str | None = None) -> None:
                """Drain UsageCollector and emit per-provider voice cost.

                Runs at session shutdown so each provider gets one record
                per session (LLM, STT, TTS) plus one for LiveKit minutes
                billed per participant-minute.
                """
                try:
                    summary = usage_collector.get_summary()
                    duration_seconds = max(
                        0.0, time.monotonic() - session_started_at_monotonic
                    )
                    duration_minutes = duration_seconds / 60.0

                    # ElevenLabs TTS (per character).
                    await record_voice_session_cost(
                        provider="elevenlabs",
                        primary_units=float(summary.tts_characters_count),
                        tenant_id=tenant_id_for_voice,
                        user_id=user_id,
                        source_module=WORK_SIM_VOICE_ELEVENLABS_TTS,
                        source_type="interaction_conversation_session",
                        source_id=bundle.session_row.id,
                    )

                    # Deepgram STT (per second of audio).
                    await record_voice_session_cost(
                        provider="deepgram",
                        primary_units=float(summary.stt_audio_duration),
                        tenant_id=tenant_id_for_voice,
                        user_id=user_id,
                        source_module=WORK_SIM_VOICE_DEEPGRAM_STT,
                        source_type="interaction_conversation_session",
                        source_id=bundle.session_row.id,
                    )

                    # OpenAI LLM tokens consumed during the voice session.
                    # The voice agent uses standard chat completions (see
                    # _build_openai_llm — `livekit.plugins.openai.LLM(...)`
                    # not the Realtime API), so these tokens are priced
                    # against the standard chat rates in voice_pricing.py
                    # under provider="openai". UsageCollector bins both
                    # LLMMetrics and RealtimeModelMetrics into the same
                    # prompt/completion counters, so if we ever do switch
                    # to Realtime, we'd want to introduce a separate
                    # provider="openai_realtime" entry then.
                    await record_voice_session_cost(
                        provider="openai",
                        primary_units=float(summary.llm_prompt_tokens or 0),
                        secondary_units=float(summary.llm_completion_tokens or 0),
                        tenant_id=tenant_id_for_voice,
                        user_id=user_id,
                        source_module=WORK_SIM_VOICE_OPENAI_CHAT,
                        source_type="interaction_conversation_session",
                        source_id=bundle.session_row.id,
                    )

                    # LiveKit Cloud (per participant-minute).
                    await record_voice_session_cost(
                        provider="livekit",
                        primary_units=float(duration_minutes),
                        tenant_id=tenant_id_for_voice,
                        user_id=user_id,
                        source_module=WORK_SIM_VOICE_LIVEKIT_WEBRTC,
                        source_type="interaction_conversation_session",
                        source_id=bundle.session_row.id,
                    )

                    logger.info(
                        "Emitted voice session cost metrics (session_id={}, room={}, job_id={}, reason={}, tts_chars={}, stt_seconds={:.2f}, llm_input_tokens={}, llm_output_tokens={}, duration_minutes={:.3f}, tenant_id={})",
                        session_id,
                        room_name,
                        job_id,
                        reason or "",
                        summary.tts_characters_count,
                        summary.stt_audio_duration,
                        summary.llm_prompt_tokens,
                        summary.llm_completion_tokens,
                        duration_minutes,
                        tenant_id_for_voice or "unknown",
                    )
                except Exception:  # pragma: no cover - defensive
                    logger.exception(
                        "Failed to emit voice session cost (session_id={}, job_id={})",
                        session_id,
                        job_id,
                    )

            # Single shutdown callback: emit per-provider voice costs
            # AND flush the pending Postgres writes inline. Two separate
            # callbacks would depend on LiveKit invoking shutdown handlers
            # in FIFO order — if that ever changes, all four voice cost
            # rows per session would die un-flushed on worker teardown.
            # Inline flush makes the lifecycle self-contained.
            async def _emit_voice_costs_and_flush(reason: str | None = None) -> None:
                await _emit_voice_costs(reason=reason)
                from lib.common.cost_sink import flush_pending_cost_writes
                await flush_pending_cost_writes(timeout_seconds=5.0)

            ctx.add_shutdown_callback(_emit_voice_costs_and_flush)

            logger.debug(
                "Interaction LiveKit shutdown callback registered (session_id={}, room={}, job_id={})",
                session_id,
                room_name,
                job_id,
            )

            await publish_session_packet(
                packet_type=PacketType.LIVEKIT_DISPATCHED,
                source=LIVEKIT_PACKET_SOURCE,
                session_id=session_id,
                scene_id=scene_id,
                user_id=user_id,
                payload={
                    "roomName": room_name,
                    "participantIdentity": participant_identity,
                    "agentMode": "livekit_agents_pipeline",
                },
            )

            logger.info(
                "Interaction LiveKit starting AgentSession (session_id={}, room={}, job_id={}, participant_identity={})",
                session_id,
                room_name,
                job_id,
                participant_identity,
            )
            await session.start(
                agent=agent,
                room=ctx.room,
                room_options=room_io.RoomOptions(
                    audio_input=True,
                    audio_output=True,
                    text_input=False,
                    text_output=True,
                    participant_identity=participant_identity,
                    close_on_disconnect=True,
                    delete_room_on_close=False,
                ),
            )

            runtime = await get_session_runtime(session_id)
            await put_session_runtime(
                session_id,
                {
                    **runtime,
                    "status": "active",
                    "livekit_dispatched": True,
                    "agent_mode": "livekit_agents_pipeline",
                },
            )
            logger.info(
                "Interaction LiveKit agent session started (session_id={}, room={}, job_id={})",
                session_id,
                room_name,
                job_id,
            )

            await closed_event.wait()
            logger.info(
                "Interaction LiveKit close event observed by worker (session_id={}, room={}, job_id={})",
                session_id,
                room_name,
                job_id,
            )
        except Exception:
            logger.exception(
                "Interaction LiveKit rtc session failed (session_id={}, room={}, job_id={})",
                session_id,
                room_name,
                job_id,
            )
            raise


def _run_livekit_worker() -> int:
    if LIVEKIT_IMPORT_ERROR is not None:
        raise LIVEKIT_IMPORT_ERROR
    if LIVEKIT_SERVER is None or LIVEKIT_CLI is None:
        raise ModuleNotFoundError("livekit")

    logger.info(
        "Starting LiveKit interaction agent worker (url_configured={}, api_key_configured={}, redis_configured={}, deepgram_key={}, elevenlabs_key={}, openai_key={})",
        bool(os.getenv("LIVEKIT_URL")),
        bool(os.getenv("LIVEKIT_API_KEY")),
        bool(os.getenv("REDIS_URL")),
        bool(os.getenv("DEEPGRAM_API_KEY")),
        bool(os.getenv("ELEVEN_API_KEY") or os.getenv("ELEVENLABS_API_KEY")),
        bool(os.getenv("OPENAI_API_KEY")),
    )
    LIVEKIT_CLI.run_app(LIVEKIT_SERVER)
    return 0


def main() -> None:
    _configure_logging()
    try:
        raise SystemExit(_run_livekit_worker())
    except ModuleNotFoundError as exc:  # pragma: no cover
        logger.error(
            "LiveKit worker dependencies are missing ({}). Install livekit, livekit-agents, livekit-plugins-openai, deepgram, elevenlabs, and silero plugins.",
            exc,
        )
        raise SystemExit(2) from exc


if __name__ == "__main__":
    main()
