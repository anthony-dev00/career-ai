import pytest
from fastapi import WebSocketDisconnect

from lib.voice.work_simulations.interaction_scene.api import ws_handler


class _FakeWebSocket:
    def __init__(self, *, exc: Exception | None = None):
        self._exc = exc
        self.messages: list[dict[str, object]] = []

    async def send_json(self, payload: dict[str, object]) -> None:
        if self._exc is not None:
            raise self._exc
        self.messages.append(payload)


@pytest.mark.asyncio
async def test_safe_send_json_returns_true_for_open_socket():
    websocket = _FakeWebSocket()

    sent = await ws_handler._safe_send_json(
        websocket, {"type": "ack", "action": "session.end"}
    )

    assert sent is True
    assert websocket.messages == [{"type": "ack", "action": "session.end"}]


@pytest.mark.asyncio
async def test_safe_send_json_returns_false_after_socket_close():
    websocket = _FakeWebSocket(
        exc=RuntimeError('Cannot call "send" once a close message has been sent.')
    )

    sent = await ws_handler._safe_send_json(
        websocket, {"type": "ack", "action": "session.end"}
    )

    assert sent is False
    assert websocket.messages == []


@pytest.mark.asyncio
async def test_safe_send_json_returns_false_on_disconnect():
    websocket = _FakeWebSocket(exc=WebSocketDisconnect())

    sent = await ws_handler._safe_send_json(
        websocket, {"type": "error", "code": "internal_error"}
    )

    assert sent is False


def test_is_closed_websocket_runtime_error_matches_starlette_close_messages():
    assert (
        ws_handler._is_closed_websocket_runtime_error(
            RuntimeError('WebSocket is not connected. Need to call "accept" first.')
        )
        is True
    )
    assert (
        ws_handler._is_closed_websocket_runtime_error(
            RuntimeError('Cannot call "send" once a close message has been sent.')
        )
        is True
    )
    assert (
        ws_handler._is_closed_websocket_runtime_error(
            RuntimeError("some other runtime error")
        )
        is False
    )
