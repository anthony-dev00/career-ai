"""
Speech Analysis API routes

Inputs are audio bytes (file upload), optional transcript words JSON, and optional preferences JSON.
"""

import asyncio
import base64
import json
import os
from typing import Optional, List, Any

from loguru import logger
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Form,
)
from fastapi import Query as QueryParam

from middleware.internal_secret import verify_internal_secret
from fastapi.responses import StreamingResponse
from services.r2 import r2_service

from services.speeches.opensmile_service import extract_opensmile_features
from services.speeches.librosa_service import extract_librosa_features
from services.speeches.loudness_service import extract_loudness
from services.speeches.parselmouth_service import extract_parselmouth
from services.speeches.vad_service import extract_vad_segments
from services.speeches.features_service import build_features

router = APIRouter(prefix="/speech", tags=["speech"])

_MIN_TEXT_LENGTH = 10  # chars — below this threshold, treat page as image-only
_MAX_VISION_PAGES = 30  # cap vision API calls per request to control cost/latency


async def _extract_page_content(page) -> tuple[str, str]:
    """Return (title, text) for a PDF page.

    Uses PyMuPDF text extraction first. If the page yields fewer than
    _MIN_TEXT_LENGTH characters (image-only, chart, scanned slide), renders
    the page as a JPEG and asks OpenAI vision to describe the content.
    """
    blocks = page.get_text("blocks")
    texts = [b[4].strip() for b in blocks if len(b) >= 5 and b[4].strip()]
    full_text = "\n".join(texts)

    if len(full_text) >= _MIN_TEXT_LENGTH:
        title = texts[0] if texts else ""
        body = "\n".join(texts[1:]) if len(texts) > 1 else full_text
        return title, body

    # Vision fallback — page has no (or almost no) embedded text
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        logger.warning("_extract_page_content: OPENAI_API_KEY not set, skipping vision fallback")
        return "", full_text

    try:
        from openai import AsyncOpenAI

        pixmap = page.get_pixmap(dpi=120)
        img_b64 = base64.b64encode(pixmap.tobytes("jpeg")).decode()

        client = AsyncOpenAI(api_key=api_key)
        vision_model = os.getenv("OPENAI_VISION_MODEL", os.getenv("OPENAI_MODEL", "gpt-4o"))

        response = await client.chat.completions.create(
            model=vision_model,
            max_tokens=400,
            messages=[{
                "role": "user",
                "content": [
                    {
                        "type": "text",
                        "text": (
                            "This is a presentation slide. "
                            "Extract the content and return ONLY a JSON object with two keys: "
                            "'title' (the main heading or empty string if none) and "
                            "'text' (all other visible text, bullet points, chart labels, "
                            "axis titles, legend items — one item per line). "
                            "For charts and graphs, describe what they show "
                            "(e.g. 'Bar chart: Q1 $2M, Q2 $3.5M, Q3 $4M'). "
                            "Return only the JSON object, no markdown."
                        ),
                    },
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:image/jpeg;base64,{img_b64}",
                            "detail": "low",
                        },
                    },
                ],
            }],
        )

        raw = (response.choices[0].message.content or "").strip()
        # Strip markdown code fences if present
        raw = raw.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
        parsed = json.loads(raw)
        return str(parsed.get("title", "")), str(parsed.get("text", ""))

    except Exception as e:
        logger.warning("_extract_page_content: vision fallback failed error={}", str(e))
        return "", full_text


@router.get(
    "/internal/extract-slide-text",
    summary="Download slides from R2 and return per-slide text. Called by the Mastra speech workflow.",
    dependencies=[Depends(verify_internal_secret)],
)
async def internal_extract_slide_text(
    file_key: str = QueryParam(...),
    session_id: str = QueryParam(...),
):
    """Parse a PDF from R2 and return structured per-slide text."""
    import fitz

    try:
        slide_bytes = await r2_service.download_file(file_key)
    except Exception as e:
        logger.error("extract-slide-text: R2 download failed file_key={} error={}", file_key, str(e))
        raise HTTPException(status_code=500, detail=f"Failed to download slides: {str(e)}")

    slides: list[dict] = []

    try:
        pdf_doc = fitz.open(stream=slide_bytes, filetype="pdf")
        vision_calls = 0
        try:
            for i in range(pdf_doc.page_count):
                page = pdf_doc[i]
                # Quick text check before deciding whether to call vision
                blocks = page.get_text("blocks")
                quick_text = "\n".join(b[4].strip() for b in blocks if len(b) >= 5 and b[4].strip())
                if len(quick_text) < _MIN_TEXT_LENGTH and vision_calls >= _MAX_VISION_PAGES:
                    slides.append({"slide_number": i + 1, "title": "", "text": quick_text})
                    continue
                title, text = await _extract_page_content(page)
                if len(quick_text) < _MIN_TEXT_LENGTH:
                    vision_calls += 1
                slides.append({"slide_number": i + 1, "title": title, "text": text})
        finally:
            pdf_doc.close()
    except Exception as e:
        logger.error("extract-slide-text: PDF parsing failed error={}", str(e))
        raise HTTPException(status_code=500, detail=f"PDF extraction failed: {str(e)}")

    logger.info("extract-slide-text: parsed slides={} session_id={}", len(slides), session_id)
    return {"slides": slides, "session_id": session_id}


@router.post(
    "/features",
    summary="Fuse extractor outputs into a FeaturesPayload (SSE stream)",
    status_code=200,
    dependencies=[Depends(verify_internal_secret)],
)
async def features_endpoint(
    audio_file: UploadFile = File(..., description="Audio file to analyze"),
    words_json: Optional[str] = Form(None, description="Transcript words JSON array"),
):
    """Streams SSE progress events as each extractor completes, then emits a final 'complete' event with the full FeaturesPayload JSON."""
    audio_bytes = await audio_file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio file")

    words: List[Any] = []
    if words_json:
        try:
            words = json.loads(words_json)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid words_json: {e}")

    async def stream():
        def sse(event: str, data: dict) -> str:
            return f"event: {event}\ndata: {json.dumps(data)}\n\n"

        try:
            yield sse("start", {"message": "Starting feature extraction"})

            opensmile = await asyncio.to_thread(extract_opensmile_features, audio_bytes)
            yield sse("progress", {"step": "opensmile", "message": "OpenSMILE done"})

            librosa_result = await asyncio.to_thread(extract_librosa_features, audio_bytes)
            yield sse("progress", {"step": "librosa", "message": "Librosa done"})

            vad = await asyncio.to_thread(extract_vad_segments, audio_bytes)
            yield sse("progress", {"step": "vad", "message": "VAD done"})

            loudness = await asyncio.to_thread(extract_loudness, audio_bytes)
            yield sse("progress", {"step": "loudness", "message": "Loudness done"})

            parselmouth = await asyncio.to_thread(extract_parselmouth, audio_bytes)
            yield sse("progress", {"step": "parselmouth", "message": "Parselmouth done"})

            result = build_features(
                words=words or [],
                opensmile=opensmile,
                librosa=librosa_result,
                vad=vad,
                loudness=loudness,
                parselmouth=parselmouth,
            )
            yield sse("complete", {"result": result.model_dump()})
        except Exception as exc:
            logger.error("Feature extraction stream failed", error=str(exc), exc_info=True)
            yield sse("error", {"message": "Feature extraction failed"})

    return StreamingResponse(stream(), media_type="text/event-stream")
