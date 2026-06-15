"""Audio artifact upload helpers for persisted interaction turns."""

from __future__ import annotations

import base64
import os
import uuid
from dataclasses import dataclass

from ..constants import SERVICE_URL


INTERACTION_AUDIO_PREFIX = os.getenv(
    "INTERACTION_AUDIO_PREFIX", "interaction-sessions"
)


def build_storage_base_path(session_id: str) -> str:
    return f"{INTERACTION_AUDIO_PREFIX}/{session_id}"


def _audio_proxy_url_for_key(file_key: str) -> str:
    encoded = base64.urlsafe_b64encode(file_key.encode("utf-8")).decode("ascii").rstrip("=")
    base = SERVICE_URL.rstrip("/") if SERVICE_URL else ""
    path = f"/voice/v1/work-simulations/interaction-scenes/audio/{encoded}"
    return f"{base}{path}" if base else path


@dataclass(slots=True)
class UploadedAudioArtifact:
    file_key: str
    audio_url: str
    base_path: str
    content_type: str


async def upload_turn_audio(
    *,
    session_id: str,
    speaker: str,
    sequence: int,
    data: bytes,
    content_type: str,
    base_path: str | None = None,
    extension: str | None = None,
) -> UploadedAudioArtifact:
    from services.r2 import r2_service

    resolved_base_path = (base_path or build_storage_base_path(session_id)).rstrip("/")
    ext = f".{extension.lstrip('.')}" if extension else ""
    file_name = f"{speaker}-{sequence}-{uuid.uuid4()}{ext}"
    upload_info = await r2_service.upload_file(
        file_content=data,
        file_name=file_name,
        content_type=content_type,
        folder=resolved_base_path,
    )
    return UploadedAudioArtifact(
        file_key=upload_info.file_key,
        audio_url=_audio_proxy_url_for_key(upload_info.file_key),
        base_path=resolved_base_path,
        content_type=content_type,
    )
