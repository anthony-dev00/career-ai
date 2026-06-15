"""Load interaction scene content from SQLAlchemy models."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    InteractionObjectives,
    InteractionRubricItems,
    SimulationSceneDescription,
    SimulationSceneInteractions,
    SimulationScenes,
)

from ..types.session_models import (
    InteractionSceneContent,
    ObjectiveSummary,
    RubricItemSummary,
)


async def load_interaction_scene_content(
    db: AsyncSession, *, scene_id: str
) -> InteractionSceneContent:
    scene_result = await db.execute(
        select(SimulationScenes).where(
            SimulationScenes.id == scene_id,
            SimulationScenes.type == "interaction",
        )
    )
    scene = scene_result.scalar_one_or_none()
    if scene is None:
        raise ValueError(f"Interaction scene not found: {scene_id}")

    interaction_result = await db.execute(
        select(SimulationSceneInteractions).where(
            SimulationSceneInteractions.scene_id == scene_id
        )
    )
    interaction = interaction_result.scalar_one_or_none()
    if interaction is None:
        raise ValueError(f"Scene interaction payload missing for scene {scene_id}")

    description_result = await db.execute(
        select(SimulationSceneDescription).where(
            SimulationSceneDescription.scene_id == scene_id
        )
    )
    description = description_result.scalar_one_or_none()

    objectives_result = await db.execute(
        select(InteractionObjectives)
        .where(InteractionObjectives.interaction_id == interaction.id)
        .order_by(InteractionObjectives.order.asc())
    )
    objectives = list(objectives_result.scalars().all())

    rubric_result = await db.execute(
        select(InteractionRubricItems)
        .where(InteractionRubricItems.interaction_id == interaction.id)
        .order_by(InteractionRubricItems.key.asc())
    )
    rubric_items = list(rubric_result.scalars().all())

    return InteractionSceneContent(
        sceneId=scene.id,
        interactionId=interaction.id,
        title=scene.title,
        sceneDescriptionMarkdown=description.markdown if description else None,
        personaName=interaction.persona_name,
        personaRole=interaction.persona_role,
        personaStyle=interaction.persona_style,
        briefingOpening=interaction.briefing_opening,
        briefingSummary=interaction.briefing_summary,
        briefingSetting=interaction.briefing_setting,
        voiceId=interaction.voice_id,
        voiceModelId=interaction.voice_model_id,
        maxTurns=interaction.max_turns,
        maxDurationSec=interaction.max_duration_sec,
        objectives=[
            ObjectiveSummary(
                id=obj.id,
                order=obj.order,
                label=obj.label,
                description=obj.description,
                completionSignal=obj.completion_signal,
            )
            for obj in objectives
        ],
        rubric=[
            RubricItemSummary(
                id=item.id,
                key=item.key,
                description=item.description,
                weight=item.weight,
            )
            for item in rubric_items
        ],
    )


def default_objective_state(scene: InteractionSceneContent) -> dict[str, str]:
    return {objective.id: "pending" for objective in scene.objectives}

