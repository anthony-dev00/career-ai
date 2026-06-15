"""Persistence helpers for interaction conversation turns and scoring records."""

from __future__ import annotations

import datetime as dt
import uuid
from typing import Iterable

from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    InteractionConversationTurnScores,
    InteractionConversationTurns,
    InteractionRubricItems,
    SimulationSceneProgress,
)


async def create_user_turn(
    db: AsyncSession,
    *,
    session_id: str,
    sequence: int,
    transcript: str,
    confidence: float | None,
    audio_url: str | None = None,
    latency_ms: int | None = None,
) -> InteractionConversationTurns:
    now = dt.datetime.now(dt.timezone.utc)
    turn = InteractionConversationTurns(
        id=str(uuid.uuid4()),
        session_id=session_id,
        speaker="user",
        sequence=sequence,
        transcript=transcript,
        transcript_confidence=confidence,
        audio_url=audio_url,
        latency_ms=latency_ms,
        hint_provided=False,
        created_at=now,
        updated_at=now,
    )
    db.add(turn)
    await db.flush()
    return turn


async def create_agent_turn(
    db: AsyncSession,
    *,
    session_id: str,
    sequence: int,
    transcript: str,
    audio_url: str | None = None,
    voice_id: str | None = None,
    latency_ms: int | None = None,
    evaluation_status: str | None = None,
) -> InteractionConversationTurns:
    now = dt.datetime.now(dt.timezone.utc)
    turn = InteractionConversationTurns(
        id=str(uuid.uuid4()),
        session_id=session_id,
        speaker="agent",
        sequence=sequence,
        transcript=transcript,
        audio_url=audio_url,
        voice_id=voice_id,
        latency_ms=latency_ms,
        evaluation_status=evaluation_status,
        hint_provided=False,
        created_at=now,
        updated_at=now,
    )
    db.add(turn)
    await db.flush()
    return turn


async def get_turn_by_session_speaker_sequence(
    db: AsyncSession,
    *,
    session_id: str,
    speaker: str,
    sequence: int,
) -> InteractionConversationTurns | None:
    result = await db.execute(
        select(InteractionConversationTurns).where(
            InteractionConversationTurns.session_id == session_id,
            InteractionConversationTurns.speaker == speaker,
            InteractionConversationTurns.sequence == sequence,
        )
    )
    return result.scalar_one_or_none()


async def mark_hint_provided_for_agent_turn(
    db: AsyncSession,
    *,
    session_id: str,
    sequence: int,
) -> None:
    result = await db.execute(
        select(InteractionConversationTurns).where(
            InteractionConversationTurns.session_id == session_id,
            InteractionConversationTurns.sequence == sequence,
            InteractionConversationTurns.speaker == "agent",
        )
    )
    turn = result.scalar_one_or_none()
    if not turn:
        return
    turn.hint_provided = True
    turn.updated_at = dt.datetime.now(dt.timezone.utc)
    await db.flush()


async def update_turn_audio_artifact(
    db: AsyncSession,
    *,
    turn_id: str,
    audio_url: str,
    voice_id: str | None = None,
) -> InteractionConversationTurns | None:
    result = await db.execute(
        select(InteractionConversationTurns).where(
            InteractionConversationTurns.id == turn_id
        )
    )
    turn = result.scalar_one_or_none()
    if turn is None:
        return None
    turn.audio_url = audio_url
    if voice_id:
        turn.voice_id = voice_id
    turn.updated_at = dt.datetime.now(dt.timezone.utc)
    await db.flush()
    return turn


async def upsert_turn_rubric_scores(
    db: AsyncSession,
    *,
    turn_id: str,
    interaction_id: str,
    rubric_items: list[dict],
) -> None:
    if not rubric_items:
        return

    result = await db.execute(
        select(InteractionRubricItems).where(
            InteractionRubricItems.interaction_id == interaction_id
        )
    )
    rubric_rows = list(result.scalars().all())
    rubric_by_key = {row.key: row for row in rubric_rows}

    existing_result = await db.execute(
        select(InteractionConversationTurnScores).where(
            InteractionConversationTurnScores.turn_id == turn_id
        )
    )
    existing_rows = list(existing_result.scalars().all())
    existing_by_rubric_id = {row.rubric_id: row for row in existing_rows}

    now = dt.datetime.now(dt.timezone.utc)
    for item in rubric_items:
        rubric_key = item.get("rubric_key")
        if not rubric_key:
            continue
        rubric = rubric_by_key.get(rubric_key)
        if rubric is None:
            continue
        score_value = item.get("score")
        if score_value is None:
            continue
        score_int = int(round(float(score_value)))
        rationale = item.get("rationale")
        existing = existing_by_rubric_id.get(rubric.id)
        if existing:
            existing.score = score_int
            existing.rationale = rationale
            existing.updated_at = now
            continue
        row = InteractionConversationTurnScores(
            id=str(uuid.uuid4()),
            turn_id=turn_id,
            rubric_id=rubric.id,
            score=score_int,
            rationale=rationale,
            created_at=now,
            updated_at=now,
        )
        db.add(row)
    await db.flush()


async def upsert_scene_progress_completed(
    db: AsyncSession,
    *,
    scene_id: str,
    user_id: str,
) -> None:
    result = await db.execute(
        select(SimulationSceneProgress).where(
            and_(
                SimulationSceneProgress.scene_id == scene_id,
                SimulationSceneProgress.user_id == user_id,
            )
        )
    )
    row = result.scalar_one_or_none()
    now = dt.datetime.now(dt.timezone.utc)
    if row is None:
        row = SimulationSceneProgress(
            id=str(uuid.uuid4()),
            scene_id=scene_id,
            user_id=user_id,
            completed=True,
            created_at=now,
            updated_at=now,
            completed_at=now,
        )
        db.add(row)
    else:
        row.completed = True
        row.completed_at = row.completed_at or now
        row.updated_at = now
    await db.flush()
