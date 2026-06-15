import asyncio
import datetime as dt
import sys
from contextlib import asynccontextmanager
from types import SimpleNamespace

import pytest

from lib.voice.work_simulations.interaction_scene.domain import session_lifecycle
from lib.voice.work_simulations.interaction_scene.bus.envelope import new_envelope
from lib.voice.work_simulations.interaction_scene.constants import LIVEKIT_PACKET_SOURCE
from lib.voice.work_simulations.interaction_scene.domain.chat_history import (
    build_agent_instructions,
    build_authoritative_turn_context,
    build_chat_context,
)
from lib.voice.work_simulations.interaction_scene.domain.resume_state import (
    derive_resume_state,
)
from lib.voice.work_simulations.interaction_scene.domain.scene_loader import (
    default_objective_state,
)
from lib.voice.work_simulations.interaction_scene.livekit.audio_capture import (
    TurnAudioCapture,
)
from lib.voice.work_simulations.interaction_scene.livekit import dispatch_service
from lib.voice.work_simulations.interaction_scene.livekit import tools as agent_tools
from lib.voice.work_simulations.interaction_scene.livekit.userdata import (
    InteractionAgentUserdata,
)
from lib.voice.work_simulations.interaction_scene.services import turn_persistence
from lib.voice.work_simulations.interaction_scene.livekit.worker_entrypoint import (
    _build_openai_llm,
    _build_stt,
    _patch_roomio_stream_only_transcription_output,
    _parse_room_name_to_session_id,
    _prewarm,
)
from lib.voice.work_simulations.interaction_scene.types.session_models import (
    InteractionSnapshotResponse,
    InteractionSceneContent,
    ObjectiveSummary,
    RubricItemSummary,
    SessionDescriptor,
    SessionLimits,
)


def _make_scene_content() -> InteractionSceneContent:
    return InteractionSceneContent(
        sceneId="scene-1",
        interactionId="interaction-1",
        title="Dispatcher Handoff",
        sceneDescriptionMarkdown="Use the handoff facts and confirm open items first.",
        personaName="Next Shift Dispatcher",
        personaRole="Campus Safety Dispatcher",
        personaStyle="Direct, friendly, efficient",
        briefingOpening="I need the open items first before we wrap the shift.",
        briefingSummary="Closed wallet event at the Library and one open patrol follow-up.",
        briefingSetting="Dispatch desk at shift change.",
        voiceId="voice-123",
        voiceModelId="eleven_flash_v2_5",
        maxTurns=5,
        maxDurationSec=300,
        objectives=[
            ObjectiveSummary(
                id="obj-1",
                order=1,
                label="State the open items first",
                description="Lead with the remaining open calls.",
                completionSignal="open items listed",
            ),
            ObjectiveSummary(
                id="obj-2",
                order=2,
                label="Summarize one major event",
                description="Include the Library wallet event.",
                completionSignal="major event summarized",
            ),
        ],
        rubric=[
            RubricItemSummary(
                id="rubric-1",
                key="clarity",
                description="Uses short, plain lines.",
                weight=1,
            )
        ],
    )


def _make_session(*, resume_state_json=None):
    now = dt.datetime(2026, 1, 1, 12, 0, 0)
    return SimpleNamespace(
        id="sess-1",
        interaction_id="interaction-1",
        user_id="user-1",
        status="active",
        max_turns=5,
        max_duration_sec=300,
        objective_state={"obj-1": "pending", "obj-2": "in_progress"},
        resume_state_json=resume_state_json,
        started_at=now,
        created_at=now,
        updated_at=now,
    )


def _make_turn(
    *,
    turn_id: str,
    speaker: str,
    sequence: int,
    transcript: str,
    audio_url: str | None = None,
):
    created_at = dt.datetime(2026, 1, 1, 12, sequence, 0)
    return SimpleNamespace(
        id=turn_id,
        speaker=speaker,
        sequence=sequence,
        transcript=transcript,
        audio_url=audio_url,
        voice_id="voice-123" if speaker == "agent" else None,
        created_at=created_at,
    )


class _FakeDb:
    async def commit(self):
        return None


@asynccontextmanager
async def _noop_session_lock(session_id, *, wait_ms=2000):
    _ = (session_id, wait_ms)
    yield


@asynccontextmanager
async def _noop_scene_user_lock(scene_id, user_id, *, wait_ms=2000):
    _ = (scene_id, user_id, wait_ms)
    yield


@pytest.mark.asyncio
async def test_connect_or_resume_session_sets_livekit_agents_runtime(monkeypatch):
    scene = _make_scene_content()
    session = _make_session(resume_state_json={"version": 1, "summary": "Saved"})
    runtime_state = {
        "pending_agent_delivery": {"turn_id": "legacy"},
        "pending_completion": {"reason": "legacy"},
        "storage_base_path": "voice/sess-1",
        "kept": "value",
    }
    persisted_runtime: dict[str, object] = {}

    async def fake_load_interaction_scene_content(db, *, scene_id):
        assert scene_id == "scene-1"
        return scene

    async def fake_find_active_session_for_user_interaction(db, *, interaction_id, user_id):
        assert interaction_id == "interaction-1"
        assert user_id == "user-1"
        return session

    def fake_issue_participant_token(*, session_id, user_id):
        assert session_id == "sess-1"
        assert user_id == "user-1"
        return SimpleNamespace(
            url="wss://livekit.example.com",
            room_name="interaction_sess-1",
            token="token-123",
            participant_identity="user_user-1",
        )

    async def fake_list_turns_for_interaction_user(db, *, interaction_id, user_id):
        assert interaction_id == "interaction-1"
        assert user_id == "user-1"
        return [_make_turn(turn_id="turn-1", speaker="user", sequence=1, transcript="Open item at the library.")]

    async def fake_get_session_runtime(session_id):
        assert session_id == "sess-1"
        return dict(runtime_state)

    async def fake_put_session_runtime(session_id, data):
        assert session_id == "sess-1"
        persisted_runtime.clear()
        persisted_runtime.update(data)

    async def fake_set_active_session_for_scene_user(scene_id, user_id, session_id):
        assert (scene_id, user_id, session_id) == ("scene-1", "user-1", "sess-1")

    async def fake_ensure_interaction_agent_dispatch(*, room_name, metadata=""):
        assert room_name == "interaction_sess-1"
        assert "session_id=sess-1" in metadata
        return True

    async def fake_publish_session_packet(**kwargs):
        return None

    async def fake_publish_frontend_domain_event(**kwargs):
        return None

    monkeypatch.setattr(session_lifecycle, "load_interaction_scene_content", fake_load_interaction_scene_content)
    monkeypatch.setattr(session_lifecycle, "find_active_session_for_user_interaction", fake_find_active_session_for_user_interaction)
    monkeypatch.setattr(session_lifecycle, "issue_participant_token", fake_issue_participant_token)
    monkeypatch.setattr(
        session_lifecycle,
        "list_turns_for_interaction_user",
        fake_list_turns_for_interaction_user,
    )
    monkeypatch.setattr(session_lifecycle, "get_session_runtime", fake_get_session_runtime)
    monkeypatch.setattr(session_lifecycle, "put_session_runtime", fake_put_session_runtime)
    monkeypatch.setattr(session_lifecycle, "set_active_session_for_scene_user", fake_set_active_session_for_scene_user)
    monkeypatch.setattr(session_lifecycle, "ensure_interaction_agent_dispatch", fake_ensure_interaction_agent_dispatch)
    monkeypatch.setattr(session_lifecycle, "publish_session_packet", fake_publish_session_packet)
    monkeypatch.setattr(session_lifecycle, "publish_frontend_domain_event", fake_publish_frontend_domain_event)
    monkeypatch.setattr(session_lifecycle, "scene_user_lock", _noop_scene_user_lock)
    monkeypatch.setattr(session_lifecycle, "session_lock", _noop_session_lock)

    response, is_new = await session_lifecycle.connect_or_resume_session(
        db=_FakeDb(),
        org_ctx=SimpleNamespace(user=SimpleNamespace(id="user-1"), organization=SimpleNamespace(id="org-1")),
        scene_id="scene-1",
        service_url="https://service.example.com",
    )

    assert is_new is False
    assert response.session.sessionId == "sess-1"
    assert persisted_runtime["agent_mode"] == "livekit_agents_pipeline"
    assert persisted_runtime["resume_state_version"] == 1
    assert persisted_runtime["turns_taken"] == 1
    assert persisted_runtime["livekit_dispatched"] is True
    assert persisted_runtime["kept"] == "value"
    assert "pending_agent_delivery" not in persisted_runtime
    assert "pending_completion" not in persisted_runtime
    assert "storage_base_path" not in persisted_runtime


@pytest.mark.asyncio
async def test_connect_or_resume_session_does_not_redispatch_when_runtime_is_already_active(
    monkeypatch,
):
    scene = _make_scene_content()
    session = _make_session(resume_state_json={"version": 2, "summary": "Saved"})
    persisted_runtime: dict[str, object] = {}

    async def fake_load_interaction_scene_content(db, *, scene_id):
        assert scene_id == "scene-1"
        return scene

    async def fake_find_active_session_for_user_interaction(db, *, interaction_id, user_id):
        assert interaction_id == "interaction-1"
        assert user_id == "user-1"
        return session

    def fake_issue_participant_token(*, session_id, user_id):
        assert session_id == "sess-1"
        assert user_id == "user-1"
        return SimpleNamespace(
            url="wss://livekit.example.com",
            room_name="interaction_sess-1",
            token="token-123",
            participant_identity="user_user-1",
        )

    async def fake_list_turns_for_interaction_user(db, *, interaction_id, user_id):
        assert interaction_id == "interaction-1"
        assert user_id == "user-1"
        return []

    async def fake_get_session_runtime(session_id):
        assert session_id == "sess-1"
        return {
            "scene_id": "scene-1",
            "user_id": "user-1",
            "status": "active",
            "livekit_room_name": "interaction_sess-1",
            "livekit_participant_identity": "user_user-1",
            "livekit_dispatched": True,
            "agent_mode": "livekit_agents_pipeline",
            "end_requested": False,
            "turns_taken": 0,
        }

    async def fake_put_session_runtime(session_id, data):
        assert session_id == "sess-1"
        persisted_runtime.clear()
        persisted_runtime.update(data)

    async def fake_set_active_session_for_scene_user(scene_id, user_id, session_id):
        assert (scene_id, user_id, session_id) == ("scene-1", "user-1", "sess-1")

    async def fake_ensure_interaction_agent_dispatch(*, room_name, metadata=""):
        raise AssertionError("dispatch should not be recreated for an already-active room")

    async def fake_publish_session_packet(**kwargs):
        return None

    async def fake_publish_frontend_domain_event(**kwargs):
        return None

    monkeypatch.setattr(session_lifecycle, "load_interaction_scene_content", fake_load_interaction_scene_content)
    monkeypatch.setattr(session_lifecycle, "find_active_session_for_user_interaction", fake_find_active_session_for_user_interaction)
    monkeypatch.setattr(session_lifecycle, "issue_participant_token", fake_issue_participant_token)
    monkeypatch.setattr(
        session_lifecycle,
        "list_turns_for_interaction_user",
        fake_list_turns_for_interaction_user,
    )
    monkeypatch.setattr(session_lifecycle, "get_session_runtime", fake_get_session_runtime)
    monkeypatch.setattr(session_lifecycle, "put_session_runtime", fake_put_session_runtime)
    monkeypatch.setattr(session_lifecycle, "set_active_session_for_scene_user", fake_set_active_session_for_scene_user)
    monkeypatch.setattr(session_lifecycle, "ensure_interaction_agent_dispatch", fake_ensure_interaction_agent_dispatch)
    monkeypatch.setattr(session_lifecycle, "publish_session_packet", fake_publish_session_packet)
    monkeypatch.setattr(session_lifecycle, "publish_frontend_domain_event", fake_publish_frontend_domain_event)
    monkeypatch.setattr(session_lifecycle, "scene_user_lock", _noop_scene_user_lock)
    monkeypatch.setattr(session_lifecycle, "session_lock", _noop_session_lock)

    response, is_new = await session_lifecycle.connect_or_resume_session(
        db=_FakeDb(),
        org_ctx=SimpleNamespace(user=SimpleNamespace(id="user-1"), organization=SimpleNamespace(id="org-1")),
        scene_id="scene-1",
        service_url="https://service.example.com",
    )

    assert is_new is False
    assert response.session.sessionId == "sess-1"
    assert persisted_runtime["livekit_dispatched"] is True
    assert persisted_runtime["livekit_room_name"] == "interaction_sess-1"
    assert persisted_runtime["end_requested"] is False
    assert persisted_runtime["ended_reason"] is None


@pytest.mark.asyncio
async def test_connect_or_resume_session_serializes_dispatch_with_session_lock(
    monkeypatch,
):
    scene = _make_scene_content()
    session = _make_session(resume_state_json={"version": 1, "summary": "Saved"})
    runtime_state: dict[str, object] = {}
    persisted_runtime: dict[str, object] = {}
    dispatch_calls = 0
    session_lock_calls: list[str] = []
    scene_user_lock_calls: list[tuple[str, str]] = []
    scene_lock = asyncio.Lock()
    session_guard = asyncio.Lock()

    async def fake_load_interaction_scene_content(db, *, scene_id):
        assert scene_id == "scene-1"
        return scene

    async def fake_find_active_session_for_user_interaction(db, *, interaction_id, user_id):
        assert interaction_id == "interaction-1"
        assert user_id == "user-1"
        return session

    def fake_issue_participant_token(*, session_id, user_id):
        assert session_id == "sess-1"
        assert user_id == "user-1"
        return SimpleNamespace(
            url="wss://livekit.example.com",
            room_name="interaction_sess-1",
            token="token-123",
            participant_identity="user_user-1",
        )

    async def fake_list_turns_for_interaction_user(db, *, interaction_id, user_id):
        assert interaction_id == "interaction-1"
        assert user_id == "user-1"
        return []

    async def fake_get_session_runtime(session_id):
        assert session_id == "sess-1"
        return dict(runtime_state)

    async def fake_put_session_runtime(session_id, data):
        assert session_id == "sess-1"
        runtime_state.clear()
        runtime_state.update(data)
        persisted_runtime.clear()
        persisted_runtime.update(data)

    async def fake_set_active_session_for_scene_user(scene_id, user_id, session_id):
        assert (scene_id, user_id, session_id) == ("scene-1", "user-1", "sess-1")

    async def fake_ensure_interaction_agent_dispatch(*, room_name, metadata=""):
        nonlocal dispatch_calls
        assert room_name == "interaction_sess-1"
        assert "session_id=sess-1" in metadata
        dispatch_calls += 1
        await asyncio.sleep(0.01)
        return True

    async def fake_publish_session_packet(**kwargs):
        return None

    async def fake_publish_frontend_domain_event(**kwargs):
        return None

    @asynccontextmanager
    async def fake_session_lock(session_id, *, wait_ms=2000):
        assert wait_ms == 2000
        session_lock_calls.append(session_id)
        await session_guard.acquire()
        try:
            yield
        finally:
            session_guard.release()

    @asynccontextmanager
    async def fake_scene_user_lock(scene_id, user_id, *, wait_ms=2000):
        assert wait_ms == 2000
        scene_user_lock_calls.append((scene_id, user_id))
        await scene_lock.acquire()
        try:
            yield
        finally:
            scene_lock.release()

    monkeypatch.setattr(session_lifecycle, "load_interaction_scene_content", fake_load_interaction_scene_content)
    monkeypatch.setattr(session_lifecycle, "find_active_session_for_user_interaction", fake_find_active_session_for_user_interaction)
    monkeypatch.setattr(session_lifecycle, "issue_participant_token", fake_issue_participant_token)
    monkeypatch.setattr(
        session_lifecycle,
        "list_turns_for_interaction_user",
        fake_list_turns_for_interaction_user,
    )
    monkeypatch.setattr(session_lifecycle, "get_session_runtime", fake_get_session_runtime)
    monkeypatch.setattr(session_lifecycle, "put_session_runtime", fake_put_session_runtime)
    monkeypatch.setattr(session_lifecycle, "set_active_session_for_scene_user", fake_set_active_session_for_scene_user)
    monkeypatch.setattr(session_lifecycle, "ensure_interaction_agent_dispatch", fake_ensure_interaction_agent_dispatch)
    monkeypatch.setattr(session_lifecycle, "publish_session_packet", fake_publish_session_packet)
    monkeypatch.setattr(session_lifecycle, "publish_frontend_domain_event", fake_publish_frontend_domain_event)
    monkeypatch.setattr(session_lifecycle, "scene_user_lock", fake_scene_user_lock)
    monkeypatch.setattr(session_lifecycle, "session_lock", fake_session_lock)

    await asyncio.gather(
        session_lifecycle.connect_or_resume_session(
            db=_FakeDb(),
            org_ctx=SimpleNamespace(user=SimpleNamespace(id="user-1"), organization=SimpleNamespace(id="org-1")),
            scene_id="scene-1",
            service_url="https://service.example.com",
        ),
        session_lifecycle.connect_or_resume_session(
            db=_FakeDb(),
            org_ctx=SimpleNamespace(user=SimpleNamespace(id="user-1"), organization=SimpleNamespace(id="org-1")),
            scene_id="scene-1",
            service_url="https://service.example.com",
        ),
    )

    assert dispatch_calls == 1
    assert scene_user_lock_calls == [("scene-1", "user-1"), ("scene-1", "user-1")]
    assert session_lock_calls == ["sess-1", "sess-1"]
    assert persisted_runtime["livekit_dispatched"] is True
    assert persisted_runtime["livekit_room_name"] == "interaction_sess-1"


@pytest.mark.asyncio
async def test_connect_or_resume_session_serializes_first_session_creation(monkeypatch):
    scene = _make_scene_content()
    created_sessions: list[SimpleNamespace] = []
    dispatch_calls = 0
    scene_user_lock_calls: list[tuple[str, str]] = []
    scene_lock = asyncio.Lock()

    async def fake_load_interaction_scene_content(db, *, scene_id):
        assert scene_id == "scene-1"
        return scene

    async def fake_find_active_session_for_user_interaction(db, *, interaction_id, user_id):
        assert interaction_id == "interaction-1"
        assert user_id == "user-1"
        return created_sessions[0] if created_sessions else None

    async def fake_find_latest_session_for_user_interaction(db, *, interaction_id, user_id):
        _ = db
        assert interaction_id == "interaction-1"
        assert user_id == "user-1"
        return None

    async def fake_create_session(
        db,
        *,
        interaction_id,
        user_id,
        organization_id,
        max_turns,
        max_duration_sec,
        objective_state,
    ):
        _ = (db, max_turns, max_duration_sec, objective_state)
        session = SimpleNamespace(
            id=f"sess-{len(created_sessions) + 1}",
            interaction_id=interaction_id,
            user_id=user_id,
            organization_id=organization_id,
            status="active",
            max_turns=scene.maxTurns,
            max_duration_sec=scene.maxDurationSec,
            objective_state={},
            resume_state_json=None,
            started_at=dt.datetime(2026, 1, 1, 12, 0, 0),
            created_at=dt.datetime(2026, 1, 1, 12, 0, 0),
            updated_at=dt.datetime(2026, 1, 1, 12, 0, 0),
        )
        created_sessions.append(session)
        return session

    def fake_issue_participant_token(*, session_id, user_id):
        return SimpleNamespace(
            url="wss://livekit.example.com",
            room_name=f"interaction_{session_id}",
            token="token-123",
            participant_identity=f"user_{user_id}",
        )

    async def fake_list_turns_for_interaction_user(db, *, interaction_id, user_id):
        _ = (db, interaction_id, user_id)
        return []

    runtime_by_session: dict[str, dict[str, object]] = {}

    async def fake_get_session_runtime(session_id):
        return dict(runtime_by_session.get(session_id, {}))

    async def fake_put_session_runtime(session_id, data):
        runtime_by_session[session_id] = dict(data)

    async def fake_set_active_session_for_scene_user(scene_id, user_id, session_id):
        assert (scene_id, user_id) == ("scene-1", "user-1")
        assert session_id == "sess-1"

    async def fake_ensure_interaction_agent_dispatch(*, room_name, metadata=""):
        nonlocal dispatch_calls
        dispatch_calls += 1
        assert room_name == "interaction_sess-1"
        assert "session_id=sess-1" in metadata
        return True

    async def fake_publish_session_packet(**kwargs):
        return None

    async def fake_publish_frontend_domain_event(**kwargs):
        return None

    @asynccontextmanager
    async def fake_scene_user_lock(scene_id, user_id, *, wait_ms=2000):
        assert wait_ms == 2000
        scene_user_lock_calls.append((scene_id, user_id))
        await scene_lock.acquire()
        try:
            yield
        finally:
            scene_lock.release()

    monkeypatch.setattr(session_lifecycle, "load_interaction_scene_content", fake_load_interaction_scene_content)
    monkeypatch.setattr(session_lifecycle, "find_active_session_for_user_interaction", fake_find_active_session_for_user_interaction)
    monkeypatch.setattr(
        session_lifecycle,
        "find_latest_session_for_user_interaction",
        fake_find_latest_session_for_user_interaction,
    )
    monkeypatch.setattr(session_lifecycle, "create_session", fake_create_session)
    monkeypatch.setattr(session_lifecycle, "issue_participant_token", fake_issue_participant_token)
    monkeypatch.setattr(
        session_lifecycle,
        "list_turns_for_interaction_user",
        fake_list_turns_for_interaction_user,
    )
    monkeypatch.setattr(session_lifecycle, "get_session_runtime", fake_get_session_runtime)
    monkeypatch.setattr(session_lifecycle, "put_session_runtime", fake_put_session_runtime)
    monkeypatch.setattr(session_lifecycle, "set_active_session_for_scene_user", fake_set_active_session_for_scene_user)
    monkeypatch.setattr(session_lifecycle, "ensure_interaction_agent_dispatch", fake_ensure_interaction_agent_dispatch)
    monkeypatch.setattr(session_lifecycle, "publish_session_packet", fake_publish_session_packet)
    monkeypatch.setattr(session_lifecycle, "publish_frontend_domain_event", fake_publish_frontend_domain_event)
    monkeypatch.setattr(session_lifecycle, "scene_user_lock", fake_scene_user_lock)
    monkeypatch.setattr(session_lifecycle, "session_lock", _noop_session_lock)

    await asyncio.gather(
        session_lifecycle.connect_or_resume_session(
            db=_FakeDb(),
            org_ctx=SimpleNamespace(user=SimpleNamespace(id="user-1"), organization=SimpleNamespace(id="org-1")),
            scene_id="scene-1",
            service_url="https://service.example.com",
        ),
        session_lifecycle.connect_or_resume_session(
            db=_FakeDb(),
            org_ctx=SimpleNamespace(user=SimpleNamespace(id="user-1"), organization=SimpleNamespace(id="org-1")),
            scene_id="scene-1",
            service_url="https://service.example.com",
        ),
    )

    assert len(created_sessions) == 1
    assert dispatch_calls == 1
    assert scene_user_lock_calls == [("scene-1", "user-1"), ("scene-1", "user-1")]
    assert runtime_by_session["sess-1"]["end_requested"] is False


@pytest.mark.asyncio
async def test_build_ws_ready_packet_includes_current_hint(monkeypatch):
    hint_payload = {
        "type": "hint",
        "text": "Lead with the open items first.",
        "items": ["Lead with the open items first."],
        "turnSequence": 2,
        "stage": "agent",
    }
    snapshot = InteractionSnapshotResponse(
        session=SessionDescriptor(
            sessionId="sess-1",
            sceneId="scene-1",
            userId="user-1",
            status="active",
            limits=SessionLimits(maxTurns=5, maxDurationSec=300),
            startedAt="2026-01-01T12:00:00",
        ),
        history=[],
        objectiveState={"obj-1": "pending"},
        objectives=[],
        turnsTaken=2,
        currentHint=hint_payload,
    )

    async def fake_get_scene_snapshot_for_ws(*, db, user_id, scene_id):
        _ = db
        assert user_id == "user-1"
        assert scene_id == "scene-1"
        return snapshot, False, _make_scene_content()

    async def fake_count_session_connections(session_id):
        assert session_id == "sess-1"
        return 1

    monkeypatch.setattr(
        session_lifecycle,
        "get_scene_snapshot_for_ws",
        fake_get_scene_snapshot_for_ws,
    )
    monkeypatch.setattr(
        session_lifecycle,
        "count_session_connections",
        fake_count_session_connections,
    )

    packet = await session_lifecycle.build_ws_ready_packet(
        db=_FakeDb(),
        user_id="user-1",
        scene_id="scene-1",
    )

    assert packet["currentHint"] == hint_payload


@pytest.mark.asyncio
async def test_get_scene_snapshot_for_ws_creates_session_without_emitting_dispatch_requested(
    monkeypatch,
):
    scene = _make_scene_content()
    session = _make_session()
    persisted_runtime: dict[str, object] = {}
    set_active_calls: list[tuple[str, str, str]] = []

    async def fake_load_interaction_scene_content(db, *, scene_id):
        _ = db
        assert scene_id == "scene-1"
        return scene

    async def fake_get_active_session_for_scene_user(scene_id, user_id):
        assert (scene_id, user_id) == ("scene-1", "user-1")
        return None

    async def fake_get_session_owned(db, *, session_id, user_id):
        _ = (db, session_id, user_id)
        return None

    async def fake_find_active_session_for_user_interaction(db, *, interaction_id, user_id):
        _ = db
        assert interaction_id == "interaction-1"
        assert user_id == "user-1"
        return None

    async def fake_find_latest_session_for_user_interaction(db, *, interaction_id, user_id):
        _ = db
        assert interaction_id == "interaction-1"
        assert user_id == "user-1"
        return None

    async def fake_create_session(
        db,
        *,
        interaction_id,
        user_id,
        max_turns,
        max_duration_sec,
        objective_state,
    ):
        _ = db
        assert interaction_id == "interaction-1"
        assert user_id == "user-1"
        assert max_turns == scene.maxTurns
        assert max_duration_sec == scene.maxDurationSec
        assert objective_state == default_objective_state(scene)
        return session

    async def fake_set_active_session_for_scene_user(scene_id, user_id, session_id):
        set_active_calls.append((scene_id, user_id, session_id))

    async def fake_put_session_runtime(session_id, data):
        assert session_id == "sess-1"
        persisted_runtime.clear()
        persisted_runtime.update(data)

    async def fake_build_snapshot_payload(db, *, scene_id, session, scene_content=None):
        _ = db
        assert scene_id == "scene-1"
        assert session.id == "sess-1"
        assert scene_content is scene
        return InteractionSnapshotResponse(
            session=SessionDescriptor(
                sessionId="sess-1",
                sceneId="scene-1",
                userId="user-1",
                status="active",
                limits=SessionLimits(maxTurns=5, maxDurationSec=300),
                startedAt="2026-01-01T12:00:00Z",
            ),
            history=[],
            objectiveState={"obj-1": "pending"},
            objectives=[],
            turnsTaken=0,
            currentHint=None,
        )

    async def fake_publish_session_packet(**kwargs):
        raise AssertionError(
            f"websocket bootstrap must not emit dispatch packet anymore: {kwargs}"
        )

    monkeypatch.setattr(
        session_lifecycle,
        "load_interaction_scene_content",
        fake_load_interaction_scene_content,
    )
    monkeypatch.setattr(
        session_lifecycle,
        "get_active_session_for_scene_user",
        fake_get_active_session_for_scene_user,
    )
    monkeypatch.setattr(session_lifecycle, "get_session_owned", fake_get_session_owned)
    monkeypatch.setattr(
        session_lifecycle,
        "find_active_session_for_user_interaction",
        fake_find_active_session_for_user_interaction,
    )
    monkeypatch.setattr(
        session_lifecycle,
        "find_latest_session_for_user_interaction",
        fake_find_latest_session_for_user_interaction,
    )
    monkeypatch.setattr(session_lifecycle, "create_session", fake_create_session)
    monkeypatch.setattr(
        session_lifecycle,
        "set_active_session_for_scene_user",
        fake_set_active_session_for_scene_user,
    )
    monkeypatch.setattr(session_lifecycle, "put_session_runtime", fake_put_session_runtime)
    monkeypatch.setattr(
        session_lifecycle,
        "_build_snapshot_payload",
        fake_build_snapshot_payload,
    )
    monkeypatch.setattr(
        session_lifecycle,
        "publish_session_packet",
        fake_publish_session_packet,
    )
    monkeypatch.setattr(session_lifecycle, "scene_user_lock", _noop_scene_user_lock)

    snapshot, is_new, returned_scene = await session_lifecycle.get_scene_snapshot_for_ws(
        db=_FakeDb(),
        user_id="user-1",
        scene_id="scene-1",
    )

    assert is_new is True
    assert returned_scene is scene
    assert snapshot.session.sessionId == "sess-1"
    assert set_active_calls == [("scene-1", "user-1", "sess-1")]
    assert persisted_runtime["livekit_room_name"] == "interaction_sess-1"
    assert persisted_runtime["livekit_participant_identity"] == "user_user-1"
    assert persisted_runtime["livekit_dispatched"] is False
    assert persisted_runtime["current_hint"] is None


def test_derive_resume_state_and_prompt_building_include_saved_state():
    scene = _make_scene_content()
    turns = [
        _make_turn(turn_id="agent-0", speaker="agent", sequence=0, transcript="I need the open items first."),
        _make_turn(turn_id="user-1", speaker="user", sequence=1, transcript="Open call at the library entrance."),
        _make_turn(turn_id="agent-1", speaker="agent", sequence=1, transcript="Good. What major event should I log?"),
    ]
    objective_state = {"obj-1": "completed", "obj-2": "in_progress"}

    resume_state = derive_resume_state(
        scene_content=scene,
        objective_state=objective_state,
        turns=turns,
    )

    instructions = build_agent_instructions(
        scene_content=scene,
        objective_state=objective_state,
        resume_state=resume_state,
    )
    turn_context = build_authoritative_turn_context(
        scene_content=scene,
        objective_state=objective_state,
        resume_state=resume_state,
        remaining_turns=3,
    )
    chat_ctx = build_chat_context(
        turns=turns,
        scene_content=scene,
        objective_state=objective_state,
        resume_state=resume_state,
    )

    assert resume_state.last_turn_sequence == 1
    assert resume_state.last_user_intent == "Open call at the library entrance."
    assert "Saved session state:" in instructions
    assert "obj-1" in instructions and "status=completed" in instructions
    assert "live spoken question-and-answer role-play" in instructions
    assert "Never use role labels or schema prefixes in spoken text" in instructions
    assert "Do not format spoken replies as markdown" in instructions
    assert "Remaining learner turns: 3" in turn_context
    assert "Current priority objective: obj-2" in turn_context
    assert "Only mark completion from learner evidence" in turn_context
    assert "Do not add role tags or headers before your spoken line." in turn_context
    assert len(chat_ctx.items) == 4
    assert chat_ctx.items[0].text_content.startswith("Authoritative backend state")


def test_turn_audio_capture_holds_completed_payload_until_popped():
    capture = TurnAudioCapture()
    capture.begin()
    capture.append_pcm_frame(
        b"\x00\x01\x02\x03",
        sample_rate=24000,
        num_channels=1,
    )

    completed = capture.finalize()
    assert completed is not None
    assert completed.mime_type == "audio/wav"
    assert capture.pop_completed() is not None
    assert capture.pop_completed() is None


@pytest.mark.asyncio
async def test_persist_agent_turn_and_emit_can_defer_frontend_publish(monkeypatch):
    published_events: list[dict[str, object]] = []
    created_turn = SimpleNamespace(
        id="agent-turn-1",
        created_at=dt.datetime(2026, 1, 1, 12, 5, 0),
    )

    async def fake_create_agent_turn(db, **kwargs):
        _ = db
        assert kwargs["sequence"] == 2
        assert kwargs["audio_url"] is None
        return created_turn

    async def fake_get_turn_by_session_speaker_sequence(
        db, *, session_id, speaker, sequence
    ):
        _ = db
        assert session_id == "sess-1"
        assert speaker == "agent"
        assert sequence == 2
        return None

    async def fake_get_session_owned(db, *, session_id, user_id):
        _ = db
        assert session_id == "sess-1"
        assert user_id == "user-1"
        return SimpleNamespace(updated_at=None)

    async def fake_publish_frontend_domain_event(**kwargs):
        published_events.append(kwargs)

    @asynccontextmanager
    async def fake_async_session():
        yield _FakeDb()

    monkeypatch.setattr(turn_persistence, "AsyncSessionLocal", fake_async_session)
    monkeypatch.setattr(
        turn_persistence,
        "get_turn_by_session_speaker_sequence",
        fake_get_turn_by_session_speaker_sequence,
    )
    monkeypatch.setattr(turn_persistence, "create_agent_turn", fake_create_agent_turn)
    monkeypatch.setattr(turn_persistence, "get_session_owned", fake_get_session_owned)
    monkeypatch.setattr(
        turn_persistence,
        "publish_frontend_domain_event",
        fake_publish_frontend_domain_event,
    )

    turn = await turn_persistence.persist_agent_turn_and_emit(
        session_id="sess-1",
        scene_id="scene-1",
        user_id="user-1",
        sequence=2,
        transcript="Here is the handoff update.",
        voice_id="voice-1",
        completion_pending=False,
        emit_frontend=False,
    )

    assert turn is created_turn
    assert published_events == []


@pytest.mark.asyncio
async def test_persist_turn_audio_artifact_reemits_agent_response_with_audio_url(
    monkeypatch,
):
    published_events: list[dict[str, object]] = []
    enqueued_audio: list[object] = []

    async def fake_upload_turn_audio(**kwargs):
        assert kwargs["speaker"] == "agent"
        return SimpleNamespace(
            audio_url="/voice/v1/work-simulations/interaction-scenes/audio/abc123",
            file_key="audio/abc123.wav",
        )

    updated_turn = SimpleNamespace(
        id="agent-turn-1",
        speaker="agent",
        sequence=2,
        transcript="Here is the handoff update.",
        voice_id="voice-1",
        created_at=dt.datetime(2026, 1, 1, 12, 5, 0),
    )

    async def fake_update_turn_audio_artifact(db, **kwargs):
        _ = db
        assert kwargs["turn_id"] == "agent-turn-1"
        return updated_turn

    async def fake_publish_frontend_domain_event(**kwargs):
        published_events.append(kwargs)

    async def fake_enqueue_turn_audio_scoring(payload):
        enqueued_audio.append(payload)

    @asynccontextmanager
    async def fake_async_session():
        yield _FakeDb()

    monkeypatch.setattr(turn_persistence, "AsyncSessionLocal", fake_async_session)
    monkeypatch.setattr(turn_persistence, "upload_turn_audio", fake_upload_turn_audio)
    monkeypatch.setattr(
        turn_persistence,
        "update_turn_audio_artifact",
        fake_update_turn_audio_artifact,
    )
    monkeypatch.setattr(
        turn_persistence,
        "publish_frontend_domain_event",
        fake_publish_frontend_domain_event,
    )
    monkeypatch.setattr(
        turn_persistence,
        "enqueue_turn_audio_scoring",
        fake_enqueue_turn_audio_scoring,
    )

    audio_url = await turn_persistence.persist_turn_audio_artifact(
        session_id="sess-1",
        scene_id="scene-1",
        user_id="user-1",
        turn_id="agent-turn-1",
        turn_sequence=2,
        speaker="agent",
        audio_bytes=b"fake-wav",
        mime_type="audio/wav",
        voice_id="voice-1",
    )

    assert audio_url.endswith("abc123")
    assert published_events[0]["event"]["type"] == "agent_response"
    assert published_events[0]["event"]["audioUrl"] == audio_url
    assert enqueued_audio == []


@pytest.mark.asyncio
async def test_persist_turn_audio_artifact_reemits_user_transcript_with_audio_url(
    monkeypatch,
):
    published_events: list[dict[str, object]] = []
    enqueued_audio: list[object] = []

    async def fake_upload_turn_audio(**kwargs):
        assert kwargs["speaker"] == "user"
        return SimpleNamespace(
            audio_url="/voice/v1/work-simulations/interaction-scenes/audio/user123",
            file_key="audio/user123.wav",
        )

    updated_turn = SimpleNamespace(
        id="user-turn-1",
        speaker="user",
        sequence=2,
        transcript="Here is my response.",
        confidence=0.88,
        created_at=dt.datetime(2026, 1, 1, 12, 5, 0),
    )

    async def fake_update_turn_audio_artifact(db, **kwargs):
        _ = db
        assert kwargs["turn_id"] == "user-turn-1"
        return updated_turn

    async def fake_publish_frontend_domain_event(**kwargs):
        published_events.append(kwargs)

    async def fake_enqueue_turn_audio_scoring(payload):
        enqueued_audio.append(payload)

    @asynccontextmanager
    async def fake_async_session():
        yield _FakeDb()

    monkeypatch.setattr(turn_persistence, "AsyncSessionLocal", fake_async_session)
    monkeypatch.setattr(turn_persistence, "upload_turn_audio", fake_upload_turn_audio)
    monkeypatch.setattr(
        turn_persistence,
        "update_turn_audio_artifact",
        fake_update_turn_audio_artifact,
    )
    monkeypatch.setattr(
        turn_persistence,
        "publish_frontend_domain_event",
        fake_publish_frontend_domain_event,
    )
    monkeypatch.setattr(
        turn_persistence,
        "enqueue_turn_audio_scoring",
        fake_enqueue_turn_audio_scoring,
    )

    audio_url = await turn_persistence.persist_turn_audio_artifact(
        session_id="sess-1",
        scene_id="scene-1",
        user_id="user-1",
        turn_id="user-turn-1",
        turn_sequence=2,
        speaker="user",
        audio_bytes=b"fake-wav",
        mime_type="audio/wav",
    )

    assert audio_url.endswith("user123")
    assert published_events[0]["event"]["type"] == "user_transcript"
    assert published_events[0]["event"]["audioUrl"] == audio_url
    assert enqueued_audio


@pytest.mark.asyncio
async def test_request_end_interaction_sets_runtime_and_pending_completion(monkeypatch):
    runtime_state = {"status": "active"}
    persisted_runtime: dict[str, object] = {}

    async def fake_get_session_runtime(session_id):
        assert session_id == "sess-1"
        return dict(runtime_state)

    async def fake_put_session_runtime(session_id, data):
        assert session_id == "sess-1"
        persisted_runtime.clear()
        persisted_runtime.update(data)

    monkeypatch.setattr(agent_tools, "get_session_runtime", fake_get_session_runtime)
    monkeypatch.setattr(agent_tools, "put_session_runtime", fake_put_session_runtime)

    userdata = InteractionAgentUserdata(
        session_id="sess-1",
        scene_id="scene-1",
        interaction_id="interaction-1",
        user_id="user-1",
        room_name="interaction_sess-1",
        participant_identity="user_user-1",
        scene_content=_make_scene_content(),
        objective_state={"obj-1": "pending", "obj-2": "pending"},
        current_turn_sequence=1,
    )

    result = await agent_tools.request_end_interaction(
        userdata,
        reason="completed",
        summary="Learner completed the handoff cleanly.",
    )

    assert userdata.pending_completion == {
        "reason": "completed",
        "summary": "Learner completed the handoff cleanly.",
    }
    assert persisted_runtime["end_requested"] is True
    assert persisted_runtime["ended_reason"] == "completed"
    assert result["status"] == "accepted"


@pytest.mark.asyncio
async def test_mark_objective_status_auto_requests_end_when_all_objectives_complete(
    monkeypatch,
):
    scene = _make_scene_content()
    session_row = _make_session()
    session_row.objective_state = {"obj-1": "pending", "obj-2": "completed"}
    persisted_runtime: dict[str, object] = {}
    published_events: list[dict[str, object]] = []

    async def fake_get_session_owned(db, *, session_id, user_id):
        _ = db
        assert session_id == "sess-1"
        assert user_id == "user-1"
        return session_row

    async def fake_get_interaction_by_id(db, interaction_id):
        _ = db
        assert interaction_id == "interaction-1"
        return SimpleNamespace(scene_id="scene-1")

    async def fake_load_interaction_scene_content(db, *, scene_id):
        _ = db
        assert scene_id == "scene-1"
        return scene

    async def fake_publish_frontend_domain_event(**kwargs):
        published_events.append(kwargs)

    async def fake_get_session_runtime(session_id):
        assert session_id == "sess-1"
        return {"status": "active"}

    async def fake_put_session_runtime(session_id, data):
        assert session_id == "sess-1"
        persisted_runtime.clear()
        persisted_runtime.update(data)

    @asynccontextmanager
    async def fake_async_session():
        yield _FakeDb()

    monkeypatch.setattr(agent_tools, "AsyncSessionLocal", fake_async_session)
    monkeypatch.setattr(agent_tools, "get_session_owned", fake_get_session_owned)
    monkeypatch.setattr(agent_tools, "get_interaction_by_id", fake_get_interaction_by_id)
    monkeypatch.setattr(
        agent_tools,
        "load_interaction_scene_content",
        fake_load_interaction_scene_content,
    )
    monkeypatch.setattr(
        agent_tools,
        "publish_frontend_domain_event",
        fake_publish_frontend_domain_event,
    )
    monkeypatch.setattr(agent_tools, "get_session_runtime", fake_get_session_runtime)
    monkeypatch.setattr(agent_tools, "put_session_runtime", fake_put_session_runtime)

    userdata = InteractionAgentUserdata(
        session_id="sess-1",
        scene_id="scene-1",
        interaction_id="interaction-1",
        user_id="user-1",
        room_name="interaction_sess-1",
        participant_identity="user_user-1",
        scene_content=scene,
        objective_state={"obj-1": "pending", "obj-2": "completed"},
        current_turn_sequence=2,
    )

    result = await agent_tools.mark_objective_status(
        userdata,
        objective_id="obj-1",
        status="completed",
        evidence="Learner clearly listed all remaining open items and summary.",
    )

    assert result["allObjectivesCompleted"] is True
    assert result["autoEndRequested"] is True
    assert userdata.pending_completion == {
        "reason": "objectives_completed",
        "summary": "All interaction objectives were completed.",
    }
    assert userdata.session_status == "completed"
    assert persisted_runtime["end_requested"] is True
    assert persisted_runtime["ended_reason"] == "objectives_completed"
    assert published_events[0]["event"]["type"] == "checkpoint_update"


def test_parse_room_name_to_session_id_only_accepts_interaction_rooms():
    assert _parse_room_name_to_session_id("interaction_abc123") == "abc123"
    assert _parse_room_name_to_session_id("other_abc123") is None


def test_turn_to_history_item_uses_real_turn_id_for_snapshot_history():
    turn = _make_turn(
        turn_id="db-turn-123",
        speaker="user",
        sequence=6,
        transcript="Open item at the library entrance.",
        audio_url="/voice/v1/work-simulations/interaction-scenes/audio/user-turn-6",
    )

    item = session_lifecycle._turn_to_history_item(turn)

    assert item["id"] == "db-turn-123"
    assert item["turnId"] == "db-turn-123"
    assert item["audioUrl"].endswith("user-turn-6")


def test_now_iso_serializes_naive_datetimes_as_utc():
    value = session_lifecycle._now_iso(dt.datetime(2026, 2, 28, 12, 0, 0))

    assert value == "2026-02-28T12:00:00Z"


@pytest.mark.asyncio
async def test_ensure_interaction_agent_dispatch_creates_dispatch_without_room_participant_check(
    monkeypatch,
):
    create_dispatch_calls: list[object] = []

    class _FakeRoomService:
        async def create_room(self, request):
            return request

    class _FakeAgentDispatchService:
        async def list_dispatch(self, room_name):
            _ = room_name
            return []

        async def create_dispatch(self, request):
            create_dispatch_calls.append(request)
            return SimpleNamespace(id="dispatch-1")

    class _FakeLiveKitAPI:
        def __init__(self, **kwargs):
            _ = kwargs
            self.room = _FakeRoomService()
            self.agent_dispatch = _FakeAgentDispatchService()

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            _ = (exc_type, exc, tb)
            return False

    fake_api = SimpleNamespace(
        LiveKitAPI=_FakeLiveKitAPI,
        CreateRoomRequest=lambda **kwargs: SimpleNamespace(**kwargs),
        CreateAgentDispatchRequest=lambda **kwargs: SimpleNamespace(**kwargs),
    )

    monkeypatch.setattr(dispatch_service, "LIVEKIT_URL", "wss://example.livekit.cloud")
    monkeypatch.setattr(dispatch_service, "LIVEKIT_API_KEY", "key")
    monkeypatch.setattr(dispatch_service, "LIVEKIT_API_SECRET", "secret")
    monkeypatch.setitem(sys.modules, "livekit", SimpleNamespace(api=fake_api))

    ensured = await dispatch_service.ensure_interaction_agent_dispatch(
        room_name="interaction_sess_1",
        metadata="session_id=sess-1",
    )

    assert ensured is True
    assert len(create_dispatch_calls) == 1


@pytest.mark.asyncio
async def test_ensure_interaction_agent_dispatch_skips_when_agent_name_empty(
    monkeypatch,
):
    create_dispatch_calls: list[object] = []

    class _FakeRoomService:
        async def create_room(self, request):
            return request

    class _FakeAgentDispatchService:
        async def create_dispatch(self, request):
            create_dispatch_calls.append(request)
            return SimpleNamespace(id="dispatch-1")

    class _FakeLiveKitAPI:
        def __init__(self, **kwargs):
            _ = kwargs
            self.room = _FakeRoomService()
            self.agent_dispatch = _FakeAgentDispatchService()

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            _ = (exc_type, exc, tb)
            return False

    fake_api = SimpleNamespace(
        LiveKitAPI=_FakeLiveKitAPI,
        CreateRoomRequest=lambda **kwargs: SimpleNamespace(**kwargs),
        CreateAgentDispatchRequest=lambda **kwargs: SimpleNamespace(**kwargs),
    )

    monkeypatch.setattr(dispatch_service, "LIVEKIT_URL", "wss://example.livekit.cloud")
    monkeypatch.setattr(dispatch_service, "LIVEKIT_API_KEY", "key")
    monkeypatch.setattr(dispatch_service, "LIVEKIT_API_SECRET", "secret")
    monkeypatch.setattr(dispatch_service, "LIVEKIT_INTERACTION_AGENT_NAME", "")
    monkeypatch.setitem(sys.modules, "livekit", SimpleNamespace(api=fake_api))

    ensured = await dispatch_service.ensure_interaction_agent_dispatch(
        room_name="interaction_sess_2",
        metadata="session_id=sess-2",
    )

    assert ensured is False
    assert len(create_dispatch_calls) == 0


def test_livekit_packet_source_matches_bus_contract():
    envelope = new_envelope(
        packet_type="voice.test",
        source=LIVEKIT_PACKET_SOURCE,
        session_id="sess-1",
    )

    assert envelope.source == "livekit_worker"


def test_prewarm_only_loads_vad(monkeypatch):
    loaded = {}

    class _FakeProc:
        def __init__(self):
            self.userdata = {}

    def fake_load():
        loaded["vad"] = True
        return "vad-model"

    from lib.voice.work_simulations.interaction_scene.livekit import worker_entrypoint

    monkeypatch.setattr(worker_entrypoint.silero.VAD, "load", staticmethod(fake_load))

    proc = _FakeProc()
    _prewarm(proc)

    assert loaded["vad"] is True
    assert proc.userdata["vad"] == "vad-model"
    assert "turn_detector" not in proc.userdata


def test_patch_roomio_stream_only_transcription_output_uses_stream_output_only():
    captured: dict[str, object] = {}

    class _FakeTextOutput:
        def __init__(self, *, label, next_in_chain=None):
            captured["label"] = label
            captured["next_in_chain"] = next_in_chain

    class _FakeStreamOutput:
        def __init__(self, *, room, is_delta_stream, participant):
            captured["room"] = room
            captured["is_delta_stream"] = is_delta_stream
            captured["participant"] = participant
            self.room = room
            self.is_delta_stream = is_delta_stream
            self.participant = participant
            self._participant_identity = None
            self._track_id = "track-1"
            self.flushed = False
            self.reset_called = False
            self.set_participant(participant)

        def set_participant(self, participant):
            _ = participant
            raise Exception("cannot access local participant before connecting")

        def flush(self):
            self.flushed = True

        def _reset_state(self):
            self.reset_called = True

    class _FakeParticipantTranscriptionOutput:
        def __init__(self, *args, **kwargs):
            _ = (args, kwargs)
            raise AssertionError("original init should be replaced")

    fake_module = SimpleNamespace(
        _ParticipantStreamTranscriptionOutput=_FakeStreamOutput,
        _ParticipantTranscriptionOutput=_FakeParticipantTranscriptionOutput,
        io=SimpleNamespace(TextOutput=_FakeTextOutput),
    )

    patched = _patch_roomio_stream_only_transcription_output(fake_module)
    output = object.__new__(_FakeParticipantTranscriptionOutput)
    _FakeParticipantTranscriptionOutput.__init__(
        output,
        room="room-1",
        is_delta_stream=False,
        participant="agent-1",
        next_in_chain="sink",
    )

    assert patched is True
    assert captured == {
        "label": "RoomIO",
        "next_in_chain": "sink",
        "room": "room-1",
        "is_delta_stream": False,
        "participant": "agent-1",
    }
    outputs = getattr(output, "_ParticipantTranscriptionOutput__outputs")
    assert len(outputs) == 1
    assert isinstance(outputs[0], _FakeStreamOutput)
    assert outputs[0].room == "room-1"
    assert outputs[0].is_delta_stream is False
    assert outputs[0].participant == "agent-1"
    assert outputs[0]._participant_identity == "agent-1"
    assert outputs[0]._track_id is None
    assert outputs[0].flushed is True
    assert outputs[0].reset_called is True


def test_build_stt_defaults_to_deepgram_stt(monkeypatch):
    captured: dict[str, object] = {}

    class _FakeSTT:
        def __init__(self, **kwargs):
            captured["kwargs"] = kwargs

    from lib.voice.work_simulations.interaction_scene.livekit import worker_entrypoint

    monkeypatch.setattr(worker_entrypoint.deepgram, "STT", _FakeSTT)
    monkeypatch.delenv("INTERACTION_AGENT_DEEPGRAM_MODEL", raising=False)
    monkeypatch.setenv("INTERACTION_AGENT_DEEPGRAM_LANGUAGE", "en-US")
    monkeypatch.setenv("INTERACTION_AGENT_DEEPGRAM_ENDPOINTING_MS", "25")

    stt = _build_stt()

    assert isinstance(stt, _FakeSTT)
    assert captured["kwargs"]["model"] == "nova-3"
    assert captured["kwargs"]["language"] == "en-US"
    assert captured["kwargs"]["endpointing_ms"] == 25


def test_build_stt_uses_deepgram_sttv2_for_flux(monkeypatch):
    captured: dict[str, object] = {}

    class _FakeSTTv2:
        def __init__(self, **kwargs):
            captured["kwargs"] = kwargs

    from lib.voice.work_simulations.interaction_scene.livekit import worker_entrypoint

    monkeypatch.setattr(worker_entrypoint.deepgram, "STTv2", _FakeSTTv2)
    monkeypatch.setenv("INTERACTION_AGENT_DEEPGRAM_MODEL", "flux-general-en")
    monkeypatch.setenv("INTERACTION_AGENT_DEEPGRAM_ENDPOINTING_MS", "600")
    monkeypatch.setenv("INTERACTION_AGENT_DEEPGRAM_EAGER_EOT_THRESHOLD", "0.45")

    stt = _build_stt()

    assert isinstance(stt, _FakeSTTv2)
    assert captured["kwargs"] == {
        "model": "flux-general-en",
        "eager_eot_threshold": 0.45,
        "eot_timeout_ms": 600,
    }


def test_build_openai_llm_prefers_responses_api_when_available(monkeypatch):
    captured: dict[str, object] = {}

    class _FakeResponsesLLM:
        def __init__(self, *, model):
            captured["model"] = model
            captured["path"] = "responses"

    class _FakeChatLLM:
        def __init__(self, *, model):
            raise AssertionError("chat completions fallback should not be used")

    import livekit.plugins as plugins

    monkeypatch.setattr(
        plugins,
        "openai",
        SimpleNamespace(
            responses=SimpleNamespace(LLM=_FakeResponsesLLM),
            LLM=_FakeChatLLM,
        ),
        raising=False,
    )
    monkeypatch.setenv("INTERACTION_AGENT_OPENAI_MODEL", "gpt-4.1-mini")

    llm = _build_openai_llm()

    assert isinstance(llm, _FakeResponsesLLM)
    assert captured == {"model": "gpt-4.1-mini", "path": "responses"}


def test_build_openai_llm_falls_back_to_chat_completions(monkeypatch):
    captured: dict[str, object] = {}

    class _FakeChatLLM:
        def __init__(self, *, model):
            captured["model"] = model
            captured["path"] = "chat"

    import livekit.plugins as plugins

    monkeypatch.setattr(
        plugins,
        "openai",
        SimpleNamespace(LLM=_FakeChatLLM),
        raising=False,
    )
    monkeypatch.setenv("INTERACTION_AGENT_OPENAI_MODEL", "gpt-4.1-mini")

    llm = _build_openai_llm()

    assert isinstance(llm, _FakeChatLLM)
    assert captured == {"model": "gpt-4.1-mini", "path": "chat"}
