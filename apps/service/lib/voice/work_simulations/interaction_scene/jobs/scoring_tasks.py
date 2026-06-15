"""Service-owned interaction-scene scoring tasks executed via Celery."""

from __future__ import annotations

import asyncio
import datetime as dt
import json
import uuid
from typing import Any

from loguru import logger
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.celery_app import celery_app
from app.database import AsyncSessionLocal
from app.models import (
    InteractionConversationTurns,
    InteractionTurnScores,
    SimulationSceneProgress,
    SimulationSceneScores,
    SimulationScenes,
    SimulationTasks,
    SimulationSessions,
)
from ..redis.client import get_redis

INTERACTION_SCORING_CHANNEL_PREFIX = "simulation:interaction-turn-scoring:"


def _now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def _round_score(value: float) -> float:
    return float(max(0, min(100, round(value))))


def _safe_json(value: Any) -> Any:
    return json.loads(json.dumps(value))


async def _publish_scene_event(scene_id: str, payload: dict[str, Any]) -> None:
    redis = await get_redis()
    await redis.publish(f"{INTERACTION_SCORING_CHANNEL_PREFIX}{scene_id}", json.dumps(payload))


async def _recompute_session_overall_score(db: AsyncSession, *, session_id: str, user_id: str) -> float | None:
    scene_ids_result = await db.execute(
        select(SimulationScenes.id)
        .join(SimulationTasks, SimulationScenes.task_id == SimulationTasks.id)
        .where(SimulationTasks.session_id == session_id)
    )
    scene_ids = [row[0] for row in scene_ids_result.all()]
    if not scene_ids:
        return None

    rows_result = await db.execute(
        select(SimulationSceneScores, SimulationScenes)
        .join(SimulationScenes, SimulationSceneScores.scene_id == SimulationScenes.id)
        .where(
            and_(
                SimulationSceneScores.user_id == user_id,
                SimulationSceneScores.status == "completed",
                SimulationSceneScores.scene_id.in_(scene_ids),
            )
        )
    )
    rows = list(rows_result.all())
    if not rows:
        session = await db.get(SimulationSessions, session_id)
        if session is not None:
            session.overall_score = None
            session.updated_at = _now()
            await db.flush()
        return None

    weights = {
        "CHOICE": 0.3,
        "CLASSIFY": 0.2,
        "INTERACTION": 0.5,
        "DESCRIPTION": 0.0,
    }
    weighted_sum = 0.0
    total_weight = 0.0
    for score_row, scene_row in rows:
        if not score_row.max_score:
            continue
        weight = weights.get(scene_row.type, 0.1)
        weighted_sum += weight * (float(score_row.score) / float(score_row.max_score))
        total_weight += weight

    normalized = None
    if total_weight > 0:
        normalized = max(0.0, min(100.0, (weighted_sum / total_weight) * 100.0))

    session = await db.get(SimulationSessions, session_id)
    if session is not None:
        session.overall_score = normalized
        session.updated_at = _now()
        await db.flush()

    return normalized


async def _rebuild_scene_score_async(*, scene_id: str, session_id: str, user_id: str) -> dict[str, Any]:
    async with AsyncSessionLocal() as db:
        turn_scores_result = await db.execute(
            select(InteractionTurnScores, InteractionConversationTurns)
            .join(InteractionConversationTurns, InteractionTurnScores.turn_id == InteractionConversationTurns.id)
            .where(
                and_(
                    InteractionTurnScores.scene_id == scene_id,
                    InteractionTurnScores.user_id == user_id,
                )
            )
            .order_by(InteractionTurnScores.sequence.asc(), InteractionTurnScores.updated_at.asc())
        )
        turn_rows = list(turn_scores_result.all())

        total_turns_result = await db.execute(
            select(InteractionConversationTurns)
            .where(
                and_(
                    InteractionConversationTurns.session_id == session_id,
                    InteractionConversationTurns.speaker == "user",
                )
            )
        )
        total_turns = len(list(total_turns_result.scalars().all()))

        completed_scores = [row[0] for row in turn_rows if row[0].status == "completed" and row[0].final_score is not None]
        avg_score = (
            sum(float(row.final_score or 0) for row in completed_scores) / len(completed_scores)
            if completed_scores
            else None
        )
        has_running = any(row[0].status in {"queued", "running"} for row in turn_rows)
        has_failed = any(row[0].status == "failed" for row in turn_rows)

        scene_progress_result = await db.execute(
            select(SimulationSceneProgress).where(
                and_(
                    SimulationSceneProgress.scene_id == scene_id,
                    SimulationSceneProgress.user_id == user_id,
                )
            )
        )
        scene_progress = scene_progress_result.scalar_one_or_none()
        scene_completed = bool(scene_progress and scene_progress.completed)

        if scene_completed and not has_running:
            scene_status = "failed" if has_failed else "completed"
        else:
            scene_status = "running"

        scene_score_result = await db.execute(
            select(SimulationSceneScores).where(
                and_(
                    SimulationSceneScores.scene_id == scene_id,
                    SimulationSceneScores.user_id == user_id,
                )
            )
        )
        scene_score = scene_score_result.scalar_one_or_none()
        if scene_score is None:
            scene_score = SimulationSceneScores(
                id=str(uuid.uuid4()),
                scene_id=scene_id,
                user_id=user_id,
                score=float(avg_score or 0),
                max_score=100.0,
                status=scene_status,
                created_at=_now(),
                updated_at=_now(),
            )
            db.add(scene_score)

        breakdown_turns = []
        for score_row, turn_row in turn_rows:
            if score_row.status == "queued":
                audio_status = "pending"
            elif score_row.status == "running":
                audio_status = "processing"
            elif score_row.status == "completed":
                audio_status = "completed"
            else:
                audio_status = "failed"
            breakdown_turns.append(
                {
                    "id": score_row.id,
                    "turnId": score_row.turn_id,
                    "sequence": score_row.sequence,
                    "transcript": turn_row.transcript,
                    "audioKey": None,
                    "audioUrl": turn_row.audio_url,
                    "status": audio_status,
                    "overallScore": score_row.final_score,
                    "summary": score_row.rationale,
                    "scorecard": [],
                    "report": None,
                    "turnScore": {
                        "score": _round_score(score_row.llm_score or score_row.final_score or 0),
                        "rationale": score_row.rationale or "No rationale generated.",
                        "focusObjectives": list(score_row.focus_objectives or []),
                        "suggestions": list(score_row.suggestions or []),
                    }
                    if (score_row.llm_score is not None or score_row.rationale)
                    else None,
                    "startedAt": score_row.started_at.isoformat() if score_row.started_at else None,
                    "completedAt": score_row.completed_at.isoformat() if score_row.completed_at else None,
                    "error": score_row.error,
                }
            )

        scene_score.score = float(avg_score or 0)
        scene_score.max_score = 100.0
        scene_score.status = scene_status
        scene_score.breakdown = _safe_json(
            {
                "type": "interaction",
                "summary": f"Scored {len(completed_scores)}/{max(total_turns, 1)} user turns.",
                "audio": {
                    "totalTurns": total_turns,
                    "completedTurns": len(completed_scores),
                    "averageScore": round(avg_score, 1) if avg_score is not None else None,
                    "turns": breakdown_turns,
                },
            }
        )
        scene_score.error = (
            "One or more interaction turns failed to score." if scene_status == "failed" else None
        )
        scene_score.updated_at = _now()

        overall_score = await _recompute_session_overall_score(db, session_id=session_id, user_id=user_id)

        scene_meta_result = await db.execute(
            select(SimulationScenes, SimulationTasks)
            .join(SimulationTasks, SimulationScenes.task_id == SimulationTasks.id)
            .where(SimulationScenes.id == scene_id)
        )
        scene_meta = scene_meta_result.first()
        scene_result = scene_meta[0] if scene_meta else None
        task = scene_meta[1] if scene_meta else None
        snapshot = {
            "sceneId": scene_id,
            "sceneType": "INTERACTION",
            "status": scene_score.status,
            "score": scene_score.score,
            "maxScore": scene_score.max_score,
            "breakdown": scene_score.breakdown,
            "error": scene_score.error,
            "updatedAt": scene_score.updated_at.isoformat(),
            "taskId": task.id if task else None,
            "taskName": task.name if task else None,
            "taskDescription": task.description if task else None,
            "sceneTitle": scene_result.title if scene_result else None,
            "progress": round((len(completed_scores) / total_turns) * 100) if total_turns else 0,
            "message": "Scoring complete" if scene_status == "completed" else "Scoring in progress",
        }

        await db.commit()

    await _publish_scene_event(
        scene_id,
        {
            "type": "scene-update",
            "sceneId": scene_id,
            "sessionId": session_id,
            "scene": snapshot,
        },
    )

    return {"scene": snapshot, "overallScore": overall_score, "sessionId": session_id}


@celery_app.task(name="lib.voice.work_simulations.interaction_scene.jobs.scoring_tasks.rebuild_scene_score")
def rebuild_scene_score(*, scene_id: str, session_id: str, user_id: str) -> dict[str, Any]:
    return asyncio.run(_rebuild_scene_score_async(scene_id=scene_id, session_id=session_id, user_id=user_id))
