"""Session completion/finalization helpers for interaction scenes."""

from __future__ import annotations

import datetime as dt

from sqlalchemy.ext.asyncio import AsyncSession

from ..bus.packet_names import PacketType
from ..bus.publisher import publish_frontend_domain_event
from ..persistence.turn_repo import upsert_scene_progress_completed, upsert_turn_rubric_scores


async def finalize_session_completion_in_db(
    *,
    db: AsyncSession,
    session_row,
    interaction_id: str,
    scene_id: str,
    user_id: str,
    agent_turn_row,
    completion: dict,
) -> dict:
    reason = str(completion.get("reason") or "completed")
    summary = str(completion.get("summary") or "Session completed.")
    score = completion.get("score")
    rubric_items = completion.get("rubric") or []
    now = dt.datetime.now(dt.timezone.utc)

    session_row.status = "completed"
    session_row.ended_at = now
    session_row.updated_at = now
    session_row.completion_reason = reason
    session_row.summary = summary
    if score is not None:
        try:
            session_row.score = int(round(float(score)))
        except Exception:
            pass
    await db.flush()

    await upsert_turn_rubric_scores(
        db,
        turn_id=agent_turn_row.id,
        interaction_id=interaction_id,
        rubric_items=rubric_items,
    )
    await upsert_scene_progress_completed(db, scene_id=scene_id, user_id=user_id)

    event_rubric: list[dict] = []
    for item in rubric_items:
        rubric_key = item.get("rubric_key")
        score_value = item.get("score")
        if rubric_key is None or score_value is None:
            continue
        event_rubric.append(
            {
                "rubricId": str(rubric_key),
                "key": str(rubric_key),
                "score": int(round(float(score_value))),
                "rationale": item.get("rationale") or None,
            }
        )

    return {
        "summary": summary,
        "completionReason": reason,
        "score": float(score) if score is not None else None,
        "rubric": event_rubric,
    }


async def emit_session_complete_event(
    *,
    session_id: str,
    scene_id: str,
    user_id: str,
    completion_event: dict,
) -> None:
    await publish_frontend_domain_event(
        packet_type=PacketType.COMPLETION_FINALIZED,
        source="livekit_worker",
        session_id=session_id,
        scene_id=scene_id,
        user_id=user_id,
        event={
            "type": "session_complete",
            **completion_event,
        },
    )
