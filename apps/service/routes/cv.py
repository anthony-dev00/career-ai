"""
CV Analysis microservice routes — Python-only ML features.
"""

from loguru import logger
from fastapi import APIRouter, Depends, HTTPException
from fastapi import Query as QueryParam

from middleware.internal_secret import verify_internal_secret
from services.r2 import r2_service

router = APIRouter(prefix="/cv", tags=["cv"])


@router.get("/internal/extract-pdf-text")
async def internal_extract_pdf_text(
    file_key: str = QueryParam(...),
    session_id: str = QueryParam(...),
    _: None = Depends(verify_internal_secret),
):
    """Download PDF from R2 and return extracted plain text. Called by the Mastra CV workflow.

    Strategy:
    1. Try PyMuPDF text extraction (fast, free).
    2. If extracted text is too short (<100 chars), the PDF is likely image-based.
       Return page images as base64 — Mastra handles the Vision call.
    """
    import base64
    import fitz
    from lib.cv.tools.extractors.pdf import PDFExtractorTool

    MIN_TEXT_LENGTH = 100  # below this threshold we treat the PDF as image-based

    try:
        pdf_bytes = await r2_service.download_file(file_key)
        logger.info("extract-pdf-text: downloaded bytes={} file_key={}", len(pdf_bytes), file_key)

        extractor = PDFExtractorTool()
        _, artifact = extractor._run(file=pdf_bytes)
        text = artifact.text.strip()
        logger.info("extract-pdf-text: pymupdf text length={}", len(text))

        if len(text) >= MIN_TEXT_LENGTH:
            return {"text": text, "session_id": session_id, "is_image_based": False}

        # Text too short — image-based PDF. Return page images as base64 so
        # Mastra can call OpenAI Vision itself (no LLM calls in this service).
        logger.info("extract-pdf-text: text too short, returning page images for Vision extraction in Mastra")

        pdf_doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        render_dpi = 150
        pages_b64: list[str] = []
        try:
            for page_num in range(pdf_doc.page_count):
                page = pdf_doc[page_num]
                mat = fitz.Matrix(render_dpi / 72, render_dpi / 72)
                pix = page.get_pixmap(matrix=mat)
                png_bytes = pix.tobytes("png")
                pages_b64.append(base64.b64encode(png_bytes).decode("utf-8"))
        finally:
            pdf_doc.close()

        logger.info("extract-pdf-text: returning {} page images for Vision", len(pages_b64))
        return {
            "text": "",
            "session_id": session_id,
            "is_image_based": True,
            "pages_b64": pages_b64,
        }

    except Exception as e:
        logger.error("extract-pdf-text: failed error={}", str(e))
        raise HTTPException(status_code=500, detail=f"PDF extraction failed: {str(e)}")
