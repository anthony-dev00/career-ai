"""Versioned packet names for the interaction scene internal bus."""

from __future__ import annotations

from enum import Enum


class PacketType(str, Enum):
    CONNECTION_OPENED = (
        "voice.work_simulations.interaction_scene.connection.opened.v1"
    )
    CONNECTION_CLOSED = (
        "voice.work_simulations.interaction_scene.connection.closed.v1"
    )
    PRESENCE_CHANGED = "voice.work_simulations.interaction_scene.presence.changed.v1"
    SESSION_START_REQUESTED = (
        "voice.work_simulations.interaction_scene.session.start_requested.v1"
    )
    SESSION_STARTED = "voice.work_simulations.interaction_scene.session.started.v1"
    SESSION_END_REQUESTED = (
        "voice.work_simulations.interaction_scene.session.end_requested.v1"
    )
    SESSION_CANCELLED = "voice.work_simulations.interaction_scene.session.cancelled.v1"
    SESSION_COMPLETED = "voice.work_simulations.interaction_scene.session.completed.v1"
    LIVEKIT_DISPATCH_REQUESTED = (
        "voice.work_simulations.interaction_scene.livekit.dispatch_requested.v1"
    )
    LIVEKIT_DISPATCHED = "voice.work_simulations.interaction_scene.livekit.dispatched.v1"
    LIVEKIT_AGENT_STATE_CHANGED = (
        "voice.work_simulations.interaction_scene.livekit.agent_state_changed.v1"
    )
    LIVEKIT_USER_STATE_CHANGED = (
        "voice.work_simulations.interaction_scene.livekit.user_state_changed.v1"
    )
    LIVEKIT_ERROR = "voice.work_simulations.interaction_scene.livekit.error.v1"
    TURN_USER_AUDIO_CAPTURED = (
        "voice.work_simulations.interaction_scene.turn.user_audio_captured.v1"
    )
    TURN_USER_TRANSCRIBED = (
        "voice.work_simulations.interaction_scene.turn.user_transcribed.v1"
    )
    TURN_USER_PERSISTED = (
        "voice.work_simulations.interaction_scene.turn.user_persisted.v1"
    )
    TURN_USER_AUDIO_UPLOADED = (
        "voice.work_simulations.interaction_scene.turn.user_audio_uploaded.v1"
    )
    TURN_AGENT_REPLY_GENERATED = (
        "voice.work_simulations.interaction_scene.turn.agent_reply_generated.v1"
    )
    TURN_AGENT_AUDIO_SYNTHESIZED = (
        "voice.work_simulations.interaction_scene.turn.agent_audio_synthesized.v1"
    )
    TURN_AGENT_AUDIO_UPLOADED = (
        "voice.work_simulations.interaction_scene.turn.agent_audio_uploaded.v1"
    )
    TURN_AGENT_PERSISTED = (
        "voice.work_simulations.interaction_scene.turn.agent_persisted.v1"
    )
    OBJECTIVE_STATUS_CHANGED = (
        "voice.work_simulations.interaction_scene.objective.status_changed.v1"
    )
    HINT_GENERATED = "voice.work_simulations.interaction_scene.hint.generated.v1"
    BUDGET_WARNING_EMITTED = (
        "voice.work_simulations.interaction_scene.budget.warning_emitted.v1"
    )
    COMPLETION_FINALIZED = (
        "voice.work_simulations.interaction_scene.completion.finalized.v1"
    )
    SCORING_TURN_AUDIO_REQUESTED = (
        "voice.work_simulations.interaction_scene.scoring.turn_audio_requested.v1"
    )
    SCORING_TURN_AUDIO_COMPLETED = (
        "voice.work_simulations.interaction_scene.scoring.turn_audio_completed.v1"
    )
    SCORING_TRANSCRIPT_REQUESTED = (
        "voice.work_simulations.interaction_scene.scoring.transcript_requested.v1"
    )
    SCORING_TRANSCRIPT_COMPLETED = (
        "voice.work_simulations.interaction_scene.scoring.transcript_completed.v1"
    )
    SCORING_FAILED = "voice.work_simulations.interaction_scene.scoring.failed.v1"
