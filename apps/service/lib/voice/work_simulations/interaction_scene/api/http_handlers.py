"""HTTP handlers for versioned interaction scene voice routes."""

from __future__ import annotations

import base64
from loguru import logger
import mimetypes

from fastapi import Depends, HTTPException, Request
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_async_db
from middleware.auth import CurrentOrganizationContext, get_current_org_user

from ..bus.packet_names import PacketType
from ..bus.publisher import publish_frontend_domain_event
from ..constants import SERVICE_URL
from ..domain.session_lifecycle import (
    connect_or_resume_session,
    end_session,
    get_session_snapshot,
)

async def connect_session_http(
    id: str,
    request: Request,
    db: AsyncSession = Depends(get_async_db),
    org_ctx: CurrentOrganizationContext = Depends(get_current_org_user),
):
    base_url = SERVICE_URL or str(request.base_url).rstrip("/")
    response, _ = await connect_or_resume_session(
        db=db,
        org_ctx=org_ctx,
        scene_id=id,
        service_url=base_url,
    )
    return response.model_dump(mode="json")


async def get_session_snapshot_http(
    id: str,
    db: AsyncSession = Depends(get_async_db),
    org_ctx: CurrentOrganizationContext = Depends(get_current_org_user),
):
    snapshot = await get_session_snapshot(db=db, org_ctx=org_ctx, session_id=id)
    return snapshot.model_dump(mode="json")


async def end_session_http(
    id: str,
    db: AsyncSession = Depends(get_async_db),
    org_ctx: CurrentOrganizationContext = Depends(get_current_org_user),
):
    response = await end_session(db=db, org_ctx=org_ctx, session_id=id)
    return response.model_dump(mode="json")


def _decode_audio_key(encoded: str) -> str:
    padding = "=" * (-len(encoded) % 4)
    try:
        return base64.urlsafe_b64decode((encoded + padding).encode("ascii")).decode(
            "utf-8"
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid audio key") from exc


_ALLOWED_AUDIO_PREFIXES = (
    "voice/",
    "audio/",
    "interaction-scenes/",
    "work-simulations/",
)


async def audio_proxy_http(
    encoded_key: str,
    org_ctx: CurrentOrganizationContext = Depends(get_current_org_user),
):
    from services.r2 import r2_service

    file_key = _decode_audio_key(encoded_key)

    # Prefix restriction: only serve files from known audio storage paths.
    if not any(file_key.startswith(p) for p in _ALLOWED_AUDIO_PREFIXES):
        raise HTTPException(
            status_code=403,
            detail="Audio key outside allowed prefix",
        )

    logger.debug(
        "Audio proxy fetch requested (user={}, encoded_len={}, file_key={})",
        org_ctx.user_id,
        len(encoded_key),
        file_key[:160],
    )
    blob = await r2_service.download_file(file_key)
    media_type, _ = mimetypes.guess_type(file_key)
    logger.debug(
        "Audio proxy fetch success (file_key={}, bytes={}, media_type={})",
        file_key[:160],
        len(blob),
        media_type or "application/octet-stream",
    )
    return Response(content=blob, media_type=media_type or "application/octet-stream")
