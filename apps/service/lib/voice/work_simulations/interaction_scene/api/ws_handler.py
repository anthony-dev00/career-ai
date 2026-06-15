"""WebSocket handler for interaction scene domain events/control."""

from __future__ import annotations

import asyncio
import contextlib
import json
from loguru import logger
import time
import uuid

from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.database import AsyncSessionLocal
from app.models import Users
from middleware.auth import _verify_token_with_expiry

from ..bus.packet_names import PacketType
from ..bus.publisher import publish_session_packet
from ..bus.stream_consumer import packet_to_frontend_ws_message
from ..domain.session_lifecycle import build_ws_ready_packet, end_session
from ..redis.connection_store import (
    count_session_connections,
    register_connection,
    touch_connection,
    unregister_connection,
)
from ..redis.presence_store import set_presence_count
from ..redis.stream_store import read_session_event_packets, touch_session_streams

async def _safe_send_json(websocket: WebSocket, payload: dict[str, object]) -> bool:
    try:
        await websocket.send_json(payload)
        return True
    except (RuntimeError, WebSocketDisconnect):
        return False


def _is_closed_websocket_runtime_error(exc: RuntimeError) -> bool:
    message = str(exc)
    return (
        "WebSocket is not connected" in message
        or 'Cannot call "send" once a close message has been sent.' in message
    )


async def _resolve_user_from_ws_token(
    websocket: WebSocket,
) -> tuple[Users, str, int]:
    """Resolve user from the WS token and return (user, raw_token, exp_timestamp)."""
    token = websocket.query_params.get("token")
    if not token:
        cookie_header = websocket.headers.get("cookie", "")
        for cookie in cookie_header.split(";"):
            key, _, value = cookie.strip().partition("=")
            if key == "access_token" and value:
                token = value
                break
            # Legacy fallback — old sessions may still carry user_token
            if key == "user_token" and value and not token:
                token = value
    if not token:
        raise ValueError("Missing token query parameter or access_token cookie")
    user_id, token_exp = await _verify_token_with_expiry(token)
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Users).where(Users.id == user_id))
        user = result.scalar_one_or_none()
        if user is None:
            raise ValueError("User not found")
        return user, token, token_exp


async def _relay_session_events(
    websocket: WebSocket, *, session_id: str, self_connection_id: str
) -> None:
    last_id = "$"
    logger.debug(
        "Interaction websocket relay started (session_id={}, connection_id={})",
        session_id,
        self_connection_id,
    )
    while True:
        last_id, records = await read_session_event_packets(
            session_id, last_id=last_id, block_ms=1000, count=50
        )
        if not records:
            continue
        for record in records:
            message = packet_to_frontend_ws_message(record)
            if message is None:
                continue
            if (
                message.get("type") == "presence"
                and isinstance(message.get("connectionId"), str)
            ):
                message["self"] = message["connectionId"] == self_connection_id
            logger.debug(
                "Interaction websocket forwarding event (session_id={}, connection_id={}, message_type={})",
                session_id,
                self_connection_id,
                message.get("type"),
            )
            await websocket.send_json(message)


_REFRESH_AHEAD_SEC = 300  # warn 5 min before expiry, matches middleware


async def interaction_scene_ws_handler(websocket: WebSocket, id: str) -> None:
    scene_id = id
    # Mutable token expiry — updated when the client sends a token_refresh msg.
    token_exp: int = 0

    try:
        user, _, token_exp = await _resolve_user_from_ws_token(websocket)
    except Exception as exc:
        logger.warning(
            "Interaction websocket authentication failed (scene_id={}, reason={})",
            scene_id,
            exc,
        )
        await websocket.accept()
        await websocket.send_json(
            {"type": "error", "code": "unauthorized", "message": str(exc)}
        )
        await websocket.close(code=4401)
        return

    await websocket.accept()

    connection_id = str(uuid.uuid4())
    relay_task: asyncio.Task | None = None
    session_id: str | None = None

    logger.info(
        "Interaction websocket accepted (scene_id={}, user_id={}, connection_id={})",
        scene_id,
        user.id,
        connection_id,
    )

    try:
        async with AsyncSessionLocal() as db:
            ready_packet = await build_ws_ready_packet(db=db, user_id=user.id, scene_id=scene_id)
            session_id = ready_packet["session"]["sessionId"]
            await register_connection(
                connection_id=connection_id,
                session_id=session_id,
                scene_id=scene_id,
                user_id=user.id,
                metadata={"opened_at_ms": int(time.time() * 1000)},
            )
            connection_count = await count_session_connections(session_id)
            await set_presence_count(session_id, connection_count)
            ready_packet["connectionCount"] = connection_count
            ready_packet["connectionId"] = connection_id
            await websocket.send_json(ready_packet)
            await websocket.send_json(
                {
                    "type": "presence",
                    "event": "joined",
                    "connectionId": connection_id,
                    "userId": user.id,
                    "connectionCount": connection_count,
                    "self": True,
                }
            )
            logger.info(
                "Interaction websocket ready sent (scene_id={}, session_id={}, user_id={}, connection_id={}, connection_count={}, is_new={})",
                scene_id,
                session_id,
                user.id,
                connection_id,
                connection_count,
                ready_packet.get("isNew"),
            )
            await publish_session_packet(
                packet_type=PacketType.CONNECTION_OPENED,
                source="ws",
                session_id=session_id,
                scene_id=scene_id,
                user_id=user.id,
                payload={
                    "connectionId": connection_id,
                    "connectionCount": connection_count,
                    "frontend_ws_message": {
                        "type": "presence",
                        "event": "joined",
                        "connectionId": connection_id,
                        "userId": user.id,
                        "connectionCount": connection_count,
                    },
                },
            )
            await publish_session_packet(
                packet_type=PacketType.PRESENCE_CHANGED,
                source="ws",
                session_id=session_id,
                scene_id=scene_id,
                user_id=user.id,
                payload={
                    "connectionCount": connection_count,
                },
            )

        relay_task = asyncio.create_task(
            _relay_session_events(
                websocket,
                session_id=session_id,
                self_connection_id=connection_id,
            ),
            name=f"interaction_scene_ws_relay:{session_id}",
        )

        while True:
            try:
                raw = await websocket.receive_text()
            except WebSocketDisconnect:
                break
            except RuntimeError as exc:
                if _is_closed_websocket_runtime_error(exc):
                    break
                raise
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                logger.warning(
                    "Interaction websocket received invalid JSON (scene_id={}, session_id={}, connection_id={}, payload_len={})",
                    scene_id,
                    session_id,
                    connection_id,
                    len(raw),
                )
                await websocket.send_json(
                    {"type": "error", "code": "invalid_payload", "message": "Invalid JSON payload"}
                )
                continue

            packet_type = msg.get("type")
            logger.debug(
                "Interaction websocket received message (scene_id={}, session_id={}, connection_id={}, packet_type={})",
                scene_id,
                session_id,
                connection_id,
                packet_type,
            )
            if packet_type == "ping":
                if session_id:
                    await touch_connection(
                        connection_id=connection_id,
                        session_id=session_id,
                        scene_id=scene_id,
                        user_id=user.id,
                    )
                    await touch_session_streams(session_id)

                # ── Token expiry check on each ping ──
                now = int(time.time())
                seconds_remaining = token_exp - now
                if seconds_remaining <= 0:
                    logger.warning(
                        "Interaction websocket token expired, closing (scene_id={}, session_id={}, connection_id={})",
                        scene_id,
                        session_id,
                        connection_id,
                    )
                    await _safe_send_json(
                        websocket,
                        {"type": "session_expired", "reason": "token_expired"},
                    )
                    await websocket.close(code=4401)
                    break
                if seconds_remaining < _REFRESH_AHEAD_SEC:
                    await _safe_send_json(
                        websocket,
                        {
                            "type": "token_expiring_soon",
                            "expiresIn": seconds_remaining,
                        },
                    )

                logger.debug(
                    "Interaction websocket ping handled (scene_id={}, session_id={}, connection_id={})",
                    scene_id,
                    session_id,
                    connection_id,
                )
                await websocket.send_json(
                    {"type": "pong", "timestamp": int(time.time() * 1000)}
                )
                continue

            if packet_type == "token_refresh":
                new_token = msg.get("token")
                if not new_token:
                    await websocket.send_json(
                        {"type": "token_refresh_failed", "reason": "missing_token"}
                    )
                    continue
                try:
                    new_user_id, new_exp = await _verify_token_with_expiry(new_token)
                    # Verify the refreshed token belongs to the same user
                    if new_user_id != user.id:
                        logger.warning(
                            "Interaction websocket token refresh user mismatch (scene_id={}, session_id={}, connection_id={}, expected={}, got={})",
                            scene_id,
                            session_id,
                            connection_id,
                            user.id,
                            new_user_id,
                        )
                        await websocket.send_json(
                            {"type": "token_refresh_failed", "reason": "user_mismatch"}
                        )
                        continue
                    token_exp = new_exp
                    logger.info(
                        "Interaction websocket token refreshed (scene_id={}, session_id={}, connection_id={}, new_exp={})",
                        scene_id,
                        session_id,
                        connection_id,
                        new_exp,
                    )
                    await websocket.send_json({"type": "token_refreshed"})
                except Exception as refresh_exc:
                    logger.warning(
                        "Interaction websocket token refresh failed (scene_id={}, session_id={}, connection_id={})",
                        scene_id,
                        session_id,
                        connection_id,
                    )
                    await websocket.send_json(
                        {"type": "token_refresh_failed", "reason": "invalid_token"}
                    )
                continue

            if packet_type == "session.end":
                logger.info(
                    "Interaction websocket requested session end (scene_id={}, session_id={}, user_id={}, connection_id={})",
                    scene_id,
                    session_id,
                    user.id,
                    connection_id,
                )
                if not session_id:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "code": "session_expired",
                            "message": "No active session for websocket",
                        }
                    )
                    continue
                async with AsyncSessionLocal() as db:
                    # Minimal org-like context for WS end; HTTP route remains authoritative for auth context.
                    class _OrgCtx:
                        def __init__(self, user):
                            self.user = user
                            self.organization = None
                            self.membership = None

                    await end_session(
                        db=db,
                        org_ctx=_OrgCtx(user),  # type: ignore[arg-type]
                        session_id=session_id,
                        reason=msg.get("reason")
                        or msg.get("payload", {}).get("reason", "ws_end"),
                    )
                    await db.commit()
                await _safe_send_json(
                    websocket,
                    {"type": "ack", "action": "session.end"},
                )
                continue

            logger.warning(
                "Interaction websocket received unsupported message (scene_id={}, session_id={}, connection_id={}, packet_type={})",
                scene_id,
                session_id,
                connection_id,
                packet_type,
            )
            await websocket.send_json(
                {
                    "type": "error",
                    "code": "invalid_payload",
                    "message": f"Unsupported message type: {packet_type}",
                }
            )

    except WebSocketDisconnect:
        logger.info(
            "Interaction websocket disconnected by client (scene_id={}, session_id={}, connection_id={})",
            scene_id,
            session_id,
            connection_id,
        )
    except Exception as exc:
        logger.exception("Interaction scene websocket failed")
        await _safe_send_json(
            websocket,
            {
                "type": "error",
                "code": "internal_error",
                "message": str(exc),
            },
        )
    finally:
        if relay_task:
            relay_task.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await relay_task
        if session_id:
            try:
                connection_count = await unregister_connection(
                    connection_id=connection_id,
                    session_id=session_id,
                    scene_id=scene_id,
                    user_id=user.id,
                )
                await set_presence_count(session_id, connection_count)
                await publish_session_packet(
                    packet_type=PacketType.CONNECTION_CLOSED,
                    source="ws",
                    session_id=session_id,
                    scene_id=scene_id,
                    user_id=user.id,
                    payload={
                        "connectionId": connection_id,
                        "connectionCount": connection_count,
                        "frontend_ws_message": {
                            "type": "presence",
                            "event": "left",
                            "connectionId": connection_id,
                            "userId": user.id,
                            "connectionCount": connection_count,
                        },
                    },
                )
                await publish_session_packet(
                    packet_type=PacketType.PRESENCE_CHANGED,
                    source="ws",
                    session_id=session_id,
                    scene_id=scene_id,
                    user_id=user.id,
                    payload={
                        "connectionCount": connection_count,
                    },
                )
                logger.info(
                    "Interaction websocket cleanup complete (scene_id={}, session_id={}, user_id={}, connection_id={}, connection_count={})",
                    scene_id,
                    session_id,
                    user.id,
                    connection_id,
                    connection_count,
                )
            except Exception:
                logger.exception("Failed to cleanup websocket connection state")
