"""Objective state helpers and checkpoint event application."""

from __future__ import annotations

import datetime as dt

from sqlalchemy.ext.asyncio import AsyncSession

from ..bus.packet_names import PacketType
from ..bus.publisher import publish_frontend_domain_event

ObjectiveStatus = str  # pending | in_progress | completed


def build_objective_state(objectives: list[dict]) -> dict[str, ObjectiveStatus]:
    return {str(obj["id"]): "pending" for obj in objectives if obj.get("id")}


def normalize_objective_state(
    objectives: list[dict],
    raw_state: dict | None,
) -> dict[str, ObjectiveStatus]:
    state = build_objective_state(objectives)
    if not isinstance(raw_state, dict):
        return state
    for key in list(state.keys()):
        value = raw_state.get(key)
        if value in {"pending", "in_progress", "completed"}:
            state[key] = value
    return state


def build_hint_objective_entries(
    *,
    objectives: list[dict],
    objective_state: dict[str, ObjectiveStatus],
) -> list[dict]:
    entries: list[dict] = []
    for idx, objective in enumerate(objectives, start=1):
        key = str(objective.get("id") or f"objective_{idx}")
        entries.append(
            {
                "key": key,
                "label": objective.get("label") or key,
                "description": objective.get("description"),
                "completionSignal": objective.get("completionSignal"),
                "status": objective_state.get(key, "pending"),
                "order": idx,
            }
        )
    return entries


async def apply_checkpoint_updates(
    *,
    db: AsyncSession,
    session_row,
    scene_id: str,
    user_id: str,
    turn_sequence: int,
    objectives: list[dict],
    updates: list[dict] | None,
) -> dict[str, ObjectiveStatus]:
    objective_state = normalize_objective_state(objectives, session_row.objective_state)
    if not updates:
        return objective_state

    objective_by_label = {
        str(obj.get("label")): str(obj.get("id"))
        for obj in objectives
        if obj.get("label") and obj.get("id")
    }

    did_update = False
    for update in updates:
        key = str(update.get("objective_id") or "").strip()
        if not key:
            continue
        if key not in objective_state and key in objective_by_label:
            key = objective_by_label[key]
        if key not in objective_state:
            continue
        status = update.get("status")
        if status not in {"pending", "in_progress", "completed"}:
            continue
        objective_state[key] = status
        did_update = True
        await publish_frontend_domain_event(
            packet_type=PacketType.OBJECTIVE_STATUS_CHANGED,
            source="livekit_worker",
            session_id=session_row.id,
            scene_id=scene_id,
            user_id=user_id,
            event={
                "type": "checkpoint_update",
                "objectiveId": key,
                "status": status,
                "turnSequence": turn_sequence,
            },
        )

    if did_update:
        session_row.objective_state = objective_state
        session_row.updated_at = dt.datetime.now(dt.timezone.utc)
        await db.flush()

    return objective_state


async def maybe_emit_budget_warning(
    *,
    session_id: str,
    scene_id: str,
    user_id: str,
    turns_taken: int,
    max_turns: int,
    started_at,
    max_duration_sec: int,
) -> None:
    remaining_turns = max_turns - turns_taken
    elapsed_sec = int(
        max((dt.datetime.now(dt.timezone.utc) - started_at).total_seconds(), 0)
    ) if started_at else 0
    remaining_seconds = max(max_duration_sec - elapsed_sec, 0)
    if remaining_turns > 2:
        return
    await publish_frontend_domain_event(
        packet_type=PacketType.BUDGET_WARNING_EMITTED,
        source="livekit_worker",
        session_id=session_id,
        scene_id=scene_id,
        user_id=user_id,
        event={
            "type": "budget_warning",
            "remainingTurns": remaining_turns,
            "remainingSeconds": remaining_seconds,
        },
    )

