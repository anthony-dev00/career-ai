"""Tool helpers for the LiveKit interaction scene agent."""

from __future__ import annotations

import datetime as dt
from typing import Literal

from app.database import AsyncSessionLocal

from ..bus.packet_names import PacketType
from ..bus.publisher import publish_frontend_domain_event
from ..constants import LIVEKIT_PACKET_SOURCE
from ..domain.objectives import normalize_objective_state
from ..domain.resume_state import build_resume_state_context
from ..domain.scene_loader import load_interaction_scene_content
from ..persistence.session_repo import (
    get_interaction_by_id,
    get_session_owned,
    list_turns_for_session,
)
from ..redis.runtime_store import get_session_runtime, put_session_runtime


async def _set_pending_completion(
    userdata,
    *,
    reason: str,
    summary: str | None,
) -> None:
    runtime = await get_session_runtime(userdata.session_id)
    await put_session_runtime(
        userdata.session_id,
        {
            **runtime,
            "end_requested": True,
            "ended_reason": reason,
        },
    )
    userdata.pending_completion = {
        "reason": reason.strip() or "completed",
        "summary": (summary or "").strip() or None,
    }
    userdata.session_status = "completed"


async def get_objectives_status(userdata) -> list[dict[str, str | int | None]]:
    async with AsyncSessionLocal() as db:
        session_row = await get_session_owned(
            db, session_id=userdata.session_id, user_id=userdata.user_id
        )
        if session_row is None:
            return []
        scene_content = await load_interaction_scene_content(
            db, scene_id=userdata.scene_id
        )
        objective_state = normalize_objective_state(
            [objective.model_dump(mode="json") for objective in scene_content.objectives],
            session_row.objective_state,
        )
        userdata.objective_state = objective_state
        return [
            {
                "id": objective.id,
                "order": objective.order,
                "label": objective.label,
                "description": objective.description,
                "completionSignal": objective.completionSignal,
                "status": objective_state.get(objective.id, "pending"),
            }
            for objective in scene_content.objectives
        ]


async def get_interaction_context(
    userdata,
    *,
    section: Literal["description", "briefing", "rubric", "resume_state", "history"],
) -> dict[str, object]:
    async with AsyncSessionLocal() as db:
        scene_content = await load_interaction_scene_content(
            db, scene_id=userdata.scene_id
        )
        if section == "description":
            return {
                "section": section,
                "markdown": scene_content.sceneDescriptionMarkdown or "",
            }
        if section == "briefing":
            return {
                "section": section,
                "opening": scene_content.briefingOpening,
                "summary": scene_content.briefingSummary,
                "setting": scene_content.briefingSetting,
            }
        if section == "rubric":
            return {
                "section": section,
                "items": [item.model_dump(mode="json") for item in scene_content.rubric],
            }
        if section == "resume_state":
            return {
                "section": section,
                "summary": build_resume_state_context(userdata.resume_state) or "",
                "raw": (
                    userdata.resume_state.model_dump(mode="json")
                    if userdata.resume_state is not None
                    else None
                ),
            }
        session_row = await get_session_owned(
            db, session_id=userdata.session_id, user_id=userdata.user_id
        )
        if session_row is None:
            return {"section": section, "items": []}
        turns = [
            turn
            for turn in await list_turns_for_session(db, session_id=userdata.session_id)
            if (turn.transcript or "").strip()
        ]
        return {
            "section": section,
            "items": [
                {
                    "speaker": turn.speaker,
                    "sequence": turn.sequence,
                    "transcript": turn.transcript,
                }
                for turn in sorted(turns, key=lambda turn: int(turn.sequence or 0))
            ],
        }


async def mark_objective_status(
    userdata,
    *,
    objective_id: str,
    status: Literal["pending", "in_progress", "completed"],
    evidence: str,
) -> dict[str, object]:
    async with AsyncSessionLocal() as db:
        session_row = await get_session_owned(
            db, session_id=userdata.session_id, user_id=userdata.user_id
        )
        if session_row is None:
            raise ValueError("Interaction session not found")
        interaction_row = await get_interaction_by_id(db, session_row.interaction_id)
        if interaction_row is None:
            raise ValueError("Interaction config not found")
        scene_content = await load_interaction_scene_content(
            db, scene_id=interaction_row.scene_id
        )
        known_ids = {objective.id for objective in scene_content.objectives}
        if objective_id not in known_ids:
            raise ValueError(f"Unknown objective id: {objective_id}")
        if status not in {"pending", "in_progress", "completed"}:
            raise ValueError(f"Invalid objective status: {status}")
        if not evidence.strip():
            raise ValueError("Evidence is required to update objective status")

        objective_state = normalize_objective_state(
            [objective.model_dump(mode="json") for objective in scene_content.objectives],
            session_row.objective_state,
        )
        changed = objective_state.get(objective_id) != status
        objective_state[objective_id] = status
        session_row.objective_state = objective_state
        session_row.updated_at = dt.datetime.now(dt.timezone.utc)
        await db.commit()

    userdata.objective_state = objective_state
    await publish_frontend_domain_event(
        packet_type=PacketType.OBJECTIVE_STATUS_CHANGED,
        source=LIVEKIT_PACKET_SOURCE,
        session_id=userdata.session_id,
        scene_id=userdata.scene_id,
        user_id=userdata.user_id,
        event={
            "type": "checkpoint_update",
            "objectiveId": objective_id,
            "status": status,
            "turnSequence": userdata.pending_agent_turn_sequence
            or userdata.current_turn_sequence,
        },
    )
    all_objectives_completed = all(
        objective_state.get(objective.id) == "completed"
        for objective in scene_content.objectives
    )
    auto_end_requested = False
    if all_objectives_completed and userdata.pending_completion is None:
        await _set_pending_completion(
            userdata,
            reason="objectives_completed",
            summary="All interaction objectives were completed.",
        )
        auto_end_requested = True
    return {
        "objectiveId": objective_id,
        "status": status,
        "changed": changed,
        "evidence": evidence.strip(),
        "allObjectivesCompleted": all_objectives_completed,
        "autoEndRequested": auto_end_requested,
    }


async def request_end_interaction(
    userdata,
    *,
    reason: str,
    summary: str | None,
) -> dict[str, object]:
    await _set_pending_completion(
        userdata,
        reason=reason,
        summary=summary,
    )
    return {
        "status": "accepted",
        "reason": userdata.pending_completion["reason"],
        "summary": userdata.pending_completion["summary"],
    }
