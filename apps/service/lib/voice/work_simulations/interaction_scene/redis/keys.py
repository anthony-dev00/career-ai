"""Redis key builders for interaction scene live coordination."""

from __future__ import annotations

from ..constants import SCORING_REQUESTS_STREAM_KEY, SCORING_RESULTS_STREAM_KEY


def session_runtime_key(session_id: str) -> str:
    return f"voice:work_simulations:interaction_scene:session:{session_id}:runtime"


def session_connections_key(session_id: str) -> str:
    return f"voice:work_simulations:interaction_scene:session:{session_id}:connections"


def connection_key(connection_id: str) -> str:
    return f"voice:work_simulations:interaction_scene:connection:{connection_id}"


def session_presence_key(session_id: str) -> str:
    return f"voice:work_simulations:interaction_scene:session:{session_id}:presence"


def session_events_stream_key(session_id: str) -> str:
    return f"voice:work_simulations:interaction_scene:session:{session_id}:events"


def session_commands_stream_key(session_id: str) -> str:
    return f"voice:work_simulations:interaction_scene:session:{session_id}:commands"


def session_lock_key(session_id: str) -> str:
    return f"voice:work_simulations:interaction_scene:session:{session_id}:lock"


def scene_user_lock_key(scene_id: str, user_id: str) -> str:
    return (
        "voice:work_simulations:interaction_scene:"
        f"scene_user:{scene_id}:{user_id}:lock"
    )


def scene_user_active_session_key(scene_id: str, user_id: str) -> str:
    return (
        "voice:work_simulations:interaction_scene:"
        f"scene_user:{scene_id}:{user_id}:active_session"
    )


def user_scene_connection_set_key(user_id: str, scene_id: str) -> str:
    return (
        "voice:work_simulations:interaction_scene:"
        f"user_scene:{user_id}:{scene_id}:connections"
    )


def scoring_requests_stream_key() -> str:
    return SCORING_REQUESTS_STREAM_KEY


def scoring_results_stream_key() -> str:
    return SCORING_RESULTS_STREAM_KEY
