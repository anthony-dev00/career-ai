"""Router factory for work-simulations interaction scene voice routes."""

from __future__ import annotations

from fastapi import APIRouter

from .http_handlers import (
    audio_proxy_http,
    connect_session_http,
    end_session_http,
    get_session_snapshot_http,
)
from .ws_handler import interaction_scene_ws_handler


def create_router() -> APIRouter:
    router = APIRouter(prefix="/work-simulations/interaction-scenes", tags=["voice"])

    router.add_api_route(
        "/sessions/{id}/connect",
        connect_session_http,
        methods=["POST"],
    )
    router.add_api_route(
        "/sessions/{id}/snapshot",
        get_session_snapshot_http,
        methods=["GET"],
    )
    router.add_api_route(
        "/sessions/{id}/end",
        end_session_http,
        methods=["POST"],
    )
    router.add_api_route(
        "/audio/{encoded_key}",
        audio_proxy_http,
        methods=["GET"],
    )
    router.add_api_websocket_route(
        "/scenes/{id}/ws",
        interaction_scene_ws_handler,
    )
    return router
