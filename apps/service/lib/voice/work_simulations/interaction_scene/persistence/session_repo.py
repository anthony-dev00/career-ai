"""Database persistence helpers for interaction conversation sessions and turns."""

from __future__ import annotations

import datetime as dt
import uuid

from sqlalchemy import case, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    InteractionConversationSessions,
    InteractionConversationTurns,
    SimulationSceneInteractions,
)

from ..constants import ACTIVE_SESSION_STATUSES


async def get_interaction_by_scene_id(
    db: AsyncSession, scene_id: str
) -> SimulationSceneInteractions | None:
    result = await db.execute(
        select(SimulationSceneInteractions).where(
            SimulationSceneInteractions.scene_id == scene_id
        )
    )
    return result.scalar_one_or_none()


async def get_interaction_by_id(
    db: AsyncSession, interaction_id: str
) -> SimulationSceneInteractions | None:
    result = await db.execute(
        select(SimulationSceneInteractions).where(
            SimulationSceneInteractions.id == interaction_id
        )
    )
    return result.scalar_one_or_none()


async def find_active_session_for_user_interaction(
    db: AsyncSession,
    *,
    interaction_id: str,
    user_id: str,
) -> InteractionConversationSessions | None:
    result = await db.execute(
        select(InteractionConversationSessions)
        .where(
            InteractionConversationSessions.interaction_id == interaction_id,
            InteractionConversationSessions.user_id == user_id,
            InteractionConversationSessions.status.in_(ACTIVE_SESSION_STATUSES),
        )
        .order_by(desc(InteractionConversationSessions.updated_at))
        .limit(1)
    )
    return result.scalar_one_or_none()


async def find_latest_session_for_user_interaction(
    db: AsyncSession,
    *,
    interaction_id: str,
    user_id: str,
) -> InteractionConversationSessions | None:
    result = await db.execute(
        select(InteractionConversationSessions)
        .where(
            InteractionConversationSessions.interaction_id == interaction_id,
            InteractionConversationSessions.user_id == user_id,
        )
        .order_by(
            desc(InteractionConversationSessions.updated_at),
            desc(InteractionConversationSessions.created_at),
        )
        .limit(1)
    )
    return result.scalar_one_or_none()


async def get_session_owned(
    db: AsyncSession, *, session_id: str, user_id: str
) -> InteractionConversationSessions | None:
    result = await db.execute(
        select(InteractionConversationSessions).where(
            InteractionConversationSessions.id == session_id,
            InteractionConversationSessions.user_id == user_id,
        )
    )
    return result.scalar_one_or_none()


async def create_session(
    db: AsyncSession,
    *,
    interaction_id: str,
    user_id: str,
    max_turns: int,
    max_duration_sec: int,
    objective_state: dict,
    organization_id: str | None = None,
) -> InteractionConversationSessions:
    now = dt.datetime.now(dt.timezone.utc)
    session = InteractionConversationSessions(
        id=str(uuid.uuid4()),
        interaction_id=interaction_id,
        user_id=user_id,
        organization_id=organization_id,
        status="active",
        max_turns=max_turns,
        max_duration_sec=max_duration_sec,
        started_at=now,
        created_at=now,
        updated_at=now,
        objective_state=objective_state,
    )
    db.add(session)
    await db.flush()
    return session


async def update_session_status(
    db: AsyncSession,
    *,
    session: InteractionConversationSessions,
    status: str,
    completion_reason: str | None = None,
    summary: str | None = None,
) -> InteractionConversationSessions:
    now = dt.datetime.now(dt.timezone.utc)
    session.status = status
    session.updated_at = now
    session.ended_at = now
    if completion_reason is not None:
        session.completion_reason = completion_reason
    if summary is not None:
        session.summary = summary
    await db.flush()
    return session


async def update_session_resume_state(
    db: AsyncSession,
    *,
    session: InteractionConversationSessions,
    resume_state_json: dict | None,
) -> InteractionConversationSessions:
    now = dt.datetime.now(dt.timezone.utc)
    session.resume_state_json = resume_state_json
    session.resume_state_updated_at = now if resume_state_json is not None else None
    session.updated_at = now
    await db.flush()
    return session


async def list_turns_for_session(
    db: AsyncSession, *, session_id: str
) -> list[InteractionConversationTurns]:
    result = await db.execute(
        select(InteractionConversationTurns)
        .where(InteractionConversationTurns.session_id == session_id)
        .order_by(
            InteractionConversationTurns.sequence.asc(),
            InteractionConversationTurns.created_at.asc(),
            InteractionConversationTurns.id.asc(),
        )
    )
    return list(result.scalars().all())


async def list_turns_for_interaction_user(
    db: AsyncSession,
    *,
    interaction_id: str,
    user_id: str,
) -> list[InteractionConversationTurns]:
    result = await db.execute(
        select(InteractionConversationTurns)
        .join(
            InteractionConversationSessions,
            InteractionConversationTurns.session_id == InteractionConversationSessions.id,
        )
        .where(
            InteractionConversationSessions.interaction_id == interaction_id,
            InteractionConversationSessions.user_id == user_id,
        )
        .order_by(
            # Use per-turn chronology across sessions so resumed calls don't appear
            # in session-sized blocks.
            func.coalesce(
                InteractionConversationTurns.created_at,
                InteractionConversationSessions.updated_at,
                InteractionConversationSessions.started_at,
                InteractionConversationSessions.created_at,
            ).asc(),
            func.coalesce(
                InteractionConversationSessions.started_at,
                InteractionConversationSessions.created_at,
            ).asc(),
            InteractionConversationTurns.sequence.asc(),
            case(
                (
                    func.lower(
                        func.coalesce(InteractionConversationTurns.speaker, "")
                    )
                    == "user",
                    0,
                ),
                else_=1,
            ).asc(),
            InteractionConversationTurns.id.asc(),
        )
    )
    return list(result.scalars().all())
