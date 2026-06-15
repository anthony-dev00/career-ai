"""Versioned voice v1 route package."""

from __future__ import annotations

from fastapi import APIRouter

from .work_simulations_interaction_scenes import router as interaction_scenes_router

router = APIRouter(prefix="/voice/v1")
router.include_router(interaction_scenes_router)

__all__ = ["router"]
