"""Shared userdata for the LiveKit interaction scene agent session."""

from __future__ import annotations

from dataclasses import dataclass, field
import datetime as dt
from typing import Literal

from ..domain.resume_state import InteractionResumeState
from ..types.session_models import InteractionSceneContent
from .audio_capture import TurnAudioCapture


SessionStatus = Literal["active", "completed", "cancelled", "timeout", "failed"]


@dataclass(slots=True)
class InteractionAgentUserdata:
    session_id: str
    scene_id: str
    interaction_id: str
    user_id: str
    room_name: str
    participant_identity: str
    scene_content: InteractionSceneContent
    objective_state: dict[str, str]
    current_turn_sequence: int
    pending_agent_turn_sequence: int | None = None
    pending_agent_turn_id: str | None = None
    resume_state: InteractionResumeState | None = None
    bootstrap_required: bool = True
    history_loaded: bool = False
    user_audio_capture: TurnAudioCapture = field(default_factory=TurnAudioCapture)
    agent_audio_capture: TurnAudioCapture = field(default_factory=TurnAudioCapture)
    last_user_turn_id: str | None = None
    last_agent_turn_id: str | None = None
    session_status: SessionStatus = "active"
    pending_completion: dict[str, str | None] | None = None
    session_started_at: dt.datetime | None = None
    pending_agent_transcript: str | None = None
    pending_agent_voice_id: str | None = None
    pending_agent_response_emitted: bool = False
