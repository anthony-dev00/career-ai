"""Durable resume-state helpers for interaction scene agent sessions."""

from __future__ import annotations

import datetime as dt

from pydantic import BaseModel, Field

from ..types.session_models import InteractionSceneContent


class InteractionResumeState(BaseModel):
    version: int = 1
    summary: str
    open_loops: list[str] = Field(default_factory=list)
    last_turn_sequence: int = 0
    last_objective_focus: str | None = None
    latest_objective_state: dict[str, str] = Field(default_factory=dict)
    last_user_intent: str | None = None
    updated_at: str


def parse_resume_state(raw: dict | None) -> InteractionResumeState | None:
    if not isinstance(raw, dict):
        return None
    try:
        return InteractionResumeState.model_validate(raw)
    except Exception:
        return None


def derive_resume_state(
    *,
    scene_content: InteractionSceneContent,
    objective_state: dict[str, str],
    turns: list[object],
) -> InteractionResumeState:
    objective_by_id = {objective.id: objective for objective in scene_content.objectives}
    open_loops = [
        objective.label
        for objective in scene_content.objectives
        if objective_state.get(objective.id, "pending") != "completed"
    ]
    last_user_turn = next(
        (
            turn
            for turn in reversed(turns)
            if (getattr(turn, "speaker", "") or "").lower() != "agent"
            and (getattr(turn, "transcript", None) or "").strip()
        ),
        None,
    )
    recent_lines: list[str] = []
    for turn in turns[-8:]:
        transcript = (getattr(turn, "transcript", None) or "").strip()
        if not transcript:
            continue
        speaker = "Agent" if (getattr(turn, "speaker", "") or "").lower() == "agent" else "User"
        recent_lines.append(f"{speaker}: {transcript}")

    if recent_lines:
        summary = "Recent conversation:\n" + "\n".join(recent_lines)
    else:
        summary = "No prior conversation history."

    first_open_objective = next(
        (
            objective_id
            for objective_id, status in objective_state.items()
            if status != "completed" and objective_id in objective_by_id
        ),
        None,
    )

    return InteractionResumeState(
        summary=summary,
        open_loops=open_loops,
        last_turn_sequence=max(
            (int(getattr(turn, "sequence", 0) or 0) for turn in turns),
            default=0,
        ),
        last_objective_focus=first_open_objective,
        latest_objective_state=dict(objective_state),
        last_user_intent=(
            (getattr(last_user_turn, "transcript", None) or "").strip() or None
        ),
        updated_at=dt.datetime.now(dt.timezone.utc).isoformat(),
    )


def build_resume_state_context(resume_state: InteractionResumeState | None) -> str | None:
    if resume_state is None:
        return None
    lines = [
        "Saved session state:",
        resume_state.summary.strip(),
    ]
    if resume_state.open_loops:
        lines.append("Open loops: " + ", ".join(resume_state.open_loops))
    if resume_state.last_user_intent:
        lines.append(f"Last learner intent: {resume_state.last_user_intent}")
    return "\n".join(line for line in lines if line)
